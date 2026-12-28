import { NextResponse } from 'next/server';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  INITIAL_PUBLICATIONS,
  INITIAL_PAPERS,
  INITIAL_ARGUMENTS,
  INITIAL_ARGUMENT_EDGES,
  INITIAL_USERS,
  INITIAL_ASSIGNMENTS,
} from '@/lib/seed-data';
import { computeSHA256 } from '@/lib/crypto';
import { solveGroundedSemantics, computeVerdictDigest } from '@/lib/dung';
import { BlindArgumentNode } from '@/types/database';

export async function GET() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('verify_publication_chain');
    if (!error && data) {
      return NextResponse.json(data);
    }
  }

  // Server-side verification fallback (verifies BOTH file_hash chain AND Claim-Trial verdict_digest)
  let prevHash = 'GENESIS';
  const tampered: Array<{
    pub_id: string;
    doi: string;
    issue: string;
    expected: string;
    actual: string;
  }> = [];

  const pubs = [...INITIAL_PUBLICATIONS].sort(
    (a, b) => new Date(a.published_at).getTime() - new Date(b.published_at).getTime()
  );

  for (const pub of pubs) {
    const paper = INITIAL_PAPERS.find((p) => p.paper_id === pub.paper_id);
    const fileHash = paper?.file_hash || '';

    if (pub.prev_block_hash !== prevHash) {
      tampered.push({
        pub_id: pub.pub_id,
        doi: pub.doi_string,
        issue: 'prev_block_hash mismatch',
        expected: prevHash,
        actual: pub.prev_block_hash,
      });
    }

    const blindNodes: BlindArgumentNode[] = INITIAL_ARGUMENTS
      .filter((a) => a.paper_id === pub.paper_id)
      .map((a) => {
        const u = INITIAL_USERS.find((usr) => usr.user_id === a.author_user_id);
        const isPub = paper?.status === 'PUBLISHED';
        const paperAssignments = INITIAL_ASSIGNMENTS
          .filter((as) => as.paper_id === pub.paper_id)
          .sort((x, y) => new Date(x.assigned_at).getTime() - new Date(y.assigned_at).getTime());
        const rn = paperAssignments.findIndex((as) => as.reviewer_id === a.author_user_id) + 1;
        return {
          ...a,
          author_user_id: isPub ? a.author_user_id : null,
          author_role: u?.role || 'AUTHOR',
          display_name: isPub && u ? `${u.first_name} ${u.last_name}` : u?.role === 'REVIEWER' ? `Reviewer #${rn || 1}` : 'Author (Blind)',
          double_blind_active: !isPub,
        };
      });

    const trial = solveGroundedSemantics(pub.paper_id, blindNodes, INITIAL_ARGUMENT_EDGES);
    const liveDigest = await computeVerdictDigest(trial);

    if (pub.verdict_digest !== liveDigest) {
      tampered.push({
        pub_id: pub.pub_id,
        doi: pub.doi_string,
        issue: 'verdict_digest mismatch',
        expected: pub.verdict_digest,
        actual: liveDigest,
      });
    }

    const payload = `${pub.prev_block_hash}${fileHash}${pub.verdict_digest}${pub.doi_string}${pub.published_at}`;
    const expectedHash = await computeSHA256(payload);

    if (pub.record_hash !== expectedHash) {
      tampered.push({
        pub_id: pub.pub_id,
        doi: pub.doi_string,
        issue: 'record_hash mismatch',
        expected: expectedHash,
        actual: pub.record_hash,
      });
    }

    prevHash = pub.record_hash;
  }

  return NextResponse.json({
    valid: tampered.length === 0,
    total: pubs.length,
    tampered_count: tampered.length,
    tampered,
    message:
      tampered.length === 0
        ? 'Chain & Claim Verdicts Intact — 0 Tampered Records'
        : 'Integrity violations detected',
  });
}

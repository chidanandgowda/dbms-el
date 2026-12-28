'use client';

import { useState } from 'react';
import {
  UserCheck,
  CheckCircle,
  BookOpen,
  GitBranch,
  AlertTriangle,
} from 'lucide-react';
import { useAcademic } from '@/lib/store';
import { getVerdictMeta } from '@/lib/dung';
import { ClaimTrialPanel } from '@/components/ClaimTrialPanel';

export default function ChairDashboard() {
  const {
    papers,
    users,
    assignReviewer,
    getPaperTrialResult,
    getTrackAnalytics,
    publishPaper,
  } = useAcademic();

  const [selectedPaperId, setSelectedPaperId] = useState(papers[4]?.paper_id || papers[0]?.paper_id || '');
  const [selectedReviewerId, setSelectedReviewerId] = useState(
    users.find((u) => u.role === 'REVIEWER')?.user_id || users[2]?.user_id || ''
  );
  const [isAssigning, setIsAssigning] = useState(false);
  const [publishingPaperId, setPublishingPaperId] = useState<string | null>(null);
  const [expandedTrialId, setExpandedTrialId] = useState<string | null>('e0000000-0000-0000-0000-000000000004');

  const trackAnalytics = getTrackAnalytics();
  const trials = papers.map((p) => ({ paper: p, trial: getPaperTrialResult(p.paper_id) }));

  const deadlockCount = trials.filter((t) => t.trial.verdict === 'NEEDS_ADJUDICATION').length;
  const publishedCount = papers.filter((p) => p.status === 'PUBLISHED').length;

  const handleAssign = async () => {
    if (!selectedPaperId || !selectedReviewerId) return;
    setIsAssigning(true);
    try {
      await assignReviewer({ paper_id: selectedPaperId, reviewer_id: selectedReviewerId });
    } catch {
      // toast shown automatically
    } finally {
      setIsAssigning(false);
    }
  };

  const handleTestSelfReview = async () => {
    const target = papers.find((p) => p.paper_id === selectedPaperId);
    if (!target) return;
    setIsAssigning(true);
    try {
      await assignReviewer({ paper_id: target.paper_id, reviewer_id: target.author_id });
    } catch {
      // trigger caught
    } finally {
      setIsAssigning(false);
    }
  };

  const handleTestInstitutionalConflict = async () => {
    setIsAssigning(true);
    try {
      const paper5 = papers.find((p) => p.paper_id === 'e0000000-0000-0000-0000-000000000005') || papers[0];
      const tumReviewer = users.find((u) => u.email === 'marcus.weber@tum.de') || users[3];
      await assignReviewer({ paper_id: paper5.paper_id, reviewer_id: tumReviewer.user_id });
    } catch {
      // trigger caught
    } finally {
      setIsAssigning(false);
    }
  };

  const handleTestReviewRing = async () => {
    setIsAssigning(true);
    try {
      const paper4 = papers.find((p) => p.paper_id === 'e0000000-0000-0000-0000-000000000004') || papers[0];
      const reviewer = users.find((u) => u.user_id === 'b0000000-0000-0000-0000-000000000001') || users[2];
      await assignReviewer({ paper_id: paper4.paper_id, reviewer_id: reviewer.user_id });
    } catch {
      // trigger caught
    } finally {
      setIsAssigning(false);
    }
  };

  const handlePromoteToLedger = async (paperId: string) => {
    setPublishingPaperId(paperId);
    try {
      await publishPaper({ paper_id: paperId });
    } catch {
      // toast explains block (e.g. deadlock or rejected)
    } finally {
      setPublishingPaperId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="border-b border-[#E2E8F0] pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Chair Dashboard
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            COI-enforced reviewer assignments, Claim-Trial cycle adjudication, and ledger promotion.
          </p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
          <span className="text-[#64748B] text-[11px] block">Total Papers</span>
          <span className="text-lg font-bold text-[#0F172A]">{papers.length}</span>
        </div>
        <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
          <span className="text-[#64748B] text-[11px] block">Cycle Deadlocks</span>
          <span className={`text-lg font-bold ${deadlockCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {deadlockCount}
          </span>
        </div>
        <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
          <span className="text-[#64748B] text-[11px] block">Qualified Accepts</span>
          <span className="text-lg font-bold text-sky-700">
            {trials.filter((t) => t.trial.verdict === 'ACCEPTED_QUALIFIED').length}
          </span>
        </div>
        <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
          <span className="text-[#64748B] text-[11px] block">Published</span>
          <span className="text-lg font-bold text-emerald-700">{publishedCount}</span>
        </div>
      </div>

      {/* 1. COI-Guarded Reviewer Assignment */}
      <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-4 shadow-xs">
        <h2 className="text-sm font-semibold text-[#0F172A]">
          Assign Reviewer (Trigger: <code className="font-mono text-xs text-indigo-700">trg_coi_guard</code>)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[#64748B] mb-1">Paper</label>
            <select
              value={selectedPaperId}
              onChange={(e) => setSelectedPaperId(e.target.value)}
              className="w-full p-2 rounded border border-[#CBD5E1] bg-white truncate"
            >
              {papers.map((p) => (
                <option key={p.paper_id} value={p.paper_id}>
                  {p.title.slice(0, 60)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[#64748B] mb-1">Reviewer</label>
            <select
              value={selectedReviewerId}
              onChange={(e) => setSelectedReviewerId(e.target.value)}
              className="w-full p-2 rounded border border-[#CBD5E1] bg-white truncate"
            >
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.first_name} {u.last_name} ({u.affiliation})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-between gap-3 text-xs">
          <button
            onClick={handleAssign}
            disabled={isAssigning}
            className="px-3.5 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded font-medium disabled:opacity-50 transition-colors flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Assign Reviewer
          </button>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-[#94A3B8]">Test conflicts:</span>
            <button
              onClick={handleTestSelfReview}
              className="px-2 py-1 bg-slate-50 border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 rounded text-[#475569] transition-colors"
            >
              Self-Review
            </button>
            <button
              onClick={handleTestInstitutionalConflict}
              className="px-2 py-1 bg-slate-50 border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 rounded text-[#475569] transition-colors"
            >
              Same Institution
            </button>
            <button
              onClick={handleTestReviewRing}
              className="px-2 py-1 bg-slate-50 border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 rounded text-[#475569] transition-colors"
            >
              Review Ring
            </button>
          </div>
        </div>
      </div>

      {/* 2. Formal Claim-Trial Verdicts & Cycle Adjudication */}
      <div className="bg-white rounded-lg border border-[#E2E8F0] p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Claim-Trial Verdicts & Cycle Adjudication
          </h2>
          <p className="text-xs text-[#64748B]">
            Acceptance emerges mathematically from undefeated claims under Dung&apos;s grounded semantics—no numeric score averages.
          </p>
        </div>

        <div className="divide-y divide-[#E2E8F0]">
          {trials.map(({ paper, trial }) => {
            const verdictMeta = getVerdictMeta(trial.verdict);
            const isPublished = paper.status === 'PUBLISHED';
            const isExpanded = expandedTrialId === paper.paper_id;
            const canPublish =
              !isPublished &&
              (trial.verdict === 'ACCEPTED' || trial.verdict === 'ACCEPTED_QUALIFIED');

            return (
              <div key={paper.paper_id} className="py-3.5 first:pt-0 last:pb-0 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-semibold ${verdictMeta.className}`}>
                        {verdictMeta.shortLabel}
                      </span>
                      {trial.summary.cycle_count > 0 && (
                        <span className="text-[10px] text-amber-700 font-medium flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {trial.cycles.map((c) => c.join(' ↔ ')).join(', ')}
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-[#64748B]">
                        Core {trial.summary.core_in} IN / {trial.summary.core_out} OUT ·{' '}
                        {trial.summary.narrowed_count} narrowed · {trial.summary.attack_count} attack(s)
                      </span>
                    </div>
                    <div className="font-semibold text-[#0F172A] truncate">{paper.title}</div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setExpandedTrialId(isExpanded ? null : paper.paper_id)}
                      className="px-2.5 py-1.5 bg-white border border-[#CBD5E1] hover:bg-slate-50 text-[#0F172A] rounded text-[11px] font-medium flex items-center gap-1"
                    >
                      <GitBranch className="w-3 h-3 text-indigo-600" />
                      {isExpanded ? 'Hide Graph' : trial.summary.cycle_count > 0 ? 'Adjudicate' : 'Inspect Graph'}
                    </button>

                    {isPublished ? (
                      <span className="text-emerald-700 flex items-center gap-1 font-medium px-2">
                        <CheckCircle className="w-3.5 h-3.5" />
                        Published
                      </span>
                    ) : (
                      <button
                        onClick={() => handlePromoteToLedger(paper.paper_id)}
                        disabled={!canPublish || publishingPaperId === paper.paper_id}
                        title={
                          canPublish
                            ? 'Hash verdict graph into the immutable publication ledger'
                            : 'Blocked until cycles are adjudicated and at least one core claim survives'
                        }
                        className="px-3 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded text-[11px] font-medium flex items-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <BookOpen className="w-3 h-3" />
                        Publish Verdict
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-2">
                    <ClaimTrialPanel
                      paperId={paper.paper_id}
                      mode={isPublished ? 'readonly' : 'chair'}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Track Verdict Analytics */}
      <div className="bg-white rounded-lg border border-[#E2E8F0] p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#0F172A]">Track Verdict Breakdown</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {trackAnalytics.map((ta) => (
            <div key={ta.track_id} className="p-3 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0] space-y-1.5">
              <div className="font-semibold text-[#0F172A]">{ta.track_name}</div>
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span>{ta.total_papers} papers</span>
                <span>
                  Pass rate:{' '}
                  <strong className="text-[#0F172A]">
                    {ta.acceptance_rate_pct !== null ? `${ta.acceptance_rate_pct}%` : '—'}
                  </strong>
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                <span className="text-emerald-700">{ta.accepted_count} Full</span>
                <span className="text-sky-700">{ta.qualified_count} Qualified</span>
                <span className="text-rose-700">{ta.rejected_count} Rejected</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

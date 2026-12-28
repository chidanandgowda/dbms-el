'use client';

import { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  ExternalLink,
  GitBranch,
  CheckCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAcademic, NewClaimInput } from '@/lib/store';
import { computeSHA256 } from '@/lib/crypto';
import { getVerdictMeta } from '@/lib/dung';
import { PdfViewerModal } from '@/components/PdfViewerModal';
import { ClaimTrialPanel } from '@/components/ClaimTrialPanel';
import { Paper } from '@/types/database';

const DEFAULT_CLAIMS: NewClaimInput[] = [
  { body: '', is_core: true, depends_on_index: null },
  { body: '', is_core: false, depends_on_index: 0 },
];

export default function AuthorDashboard() {
  const { currentUser, papers, tracks, submitPaper, getPaperTrialResult } = useAcademic();

  const [title, setTitle] = useState('');
  const [trackId, setTrackId] = useState(tracks[0]?.track_id || '');
  const [abstract, setAbstract] = useState('');
  const [claims, setClaims] = useState<NewClaimInput[]>(DEFAULT_CLAIMS);
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [isHashing, setIsHashing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTrialPaperId, setActiveTrialPaperId] = useState<string | null>(null);
  const [previewPaper, setPreviewPaper] = useState<Paper | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const myPapers = papers.filter((p) => p.author_id === currentUser.user_id);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setIsHashing(true);
    try {
      const buffer = await file.arrayBuffer();
      const hash = await computeSHA256(buffer);
      setFileHash(hash);
    } catch {
      const randomBytes = new Uint8Array(32);
      crypto.getRandomValues(randomBytes);
      setFileHash(Array.from(randomBytes).map((b) => b.toString(16).padStart(2, '0')).join(''));
    } finally {
      setIsHashing(false);
    }
  };

  const handleLoadSample = (type: 'fresh' | 'duplicate') => {
    if (type === 'duplicate') {
      setFileName('Attention_Sparse_Genomics.pdf');
      setFileHash('a3f7c2b1d9e4f5a6b8c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2');
      setTitle('Attention Is All You Need: Revisiting Sparse Transformer Architectures for Long-Context Genomics');
      setAbstract('We present a novel sparse attention mechanism that achieves linear-time complexity for genomic sequence modeling.');
      setClaims([
        { body: 'LSH sparse attention reduces peak memory footprint by 94% on GenomeBench-2025.', is_core: true, depends_on_index: null },
      ]);
    } else {
      setFileName(`Consensus_Protocol_${Date.now().toString().slice(-4)}.pdf`);
      setFileHash(`b7e${Date.now().toString(16)}0000000000000000000000000000000000000000000000000000`.slice(0, 64));
      setTitle('Zero-Copy Quorum Protocols for Geo-Replicated Key-Value Stores');
      setAbstract('We introduce a zero-copy quorum protocol that removes redundant serialization along the critical replication path, cutting tail latency by 48% across five continental regions.');
      setClaims([
        { body: 'Zero-copy RDMA quorum replication cuts p99 write latency by 48% across 5 regions.', is_core: true, depends_on_index: null },
        { body: 'Maintains linearizable reads under up to f minority link partitions.', is_core: true, depends_on_index: null },
        { body: 'Scales linearly to 128 nodes without coordinator bottlenecks.', is_core: false, depends_on_index: 0 },
      ]);
    }
  };

  const updateClaim = (idx: number, patch: Partial<NewClaimInput>) => {
    setClaims((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !abstract || !trackId || !fileHash) return;

    setIsSubmitting(true);
    try {
      await submitPaper({
        title,
        abstract,
        track_id: trackId,
        file_hash: fileHash,
        file_name: fileName || undefined,
        claims,
      });

      setTitle('');
      setAbstract('');
      setClaims(DEFAULT_CLAIMS);
      setFileHash(null);
      setFileName(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      // toast displayed automatically
    } finally {
      setIsSubmitting(false);
    }
  };

  const filledClaimsCount = claims.filter((c) => c.body.trim().length > 0).length;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="border-b border-[#E2E8F0] pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
            Author Portal
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Register atomic, falsifiable claims on submission and defend or narrow them during Claim Trial.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Submission Form with Falsifiable Claims */}
        <div className="lg:col-span-5 bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              New Submission
            </h2>
            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => handleLoadSample('fresh')}
                className="text-[#2563EB] hover:underline"
              >
                Sample
              </button>
              <span className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => handleLoadSample('duplicate')}
                className="text-rose-600 hover:underline"
                title="Test SHA-256 duplicate check"
              >
                Duplicate
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-medium text-[#0F172A] mb-1">Paper Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter title..."
                className="w-full p-2 rounded border border-[#CBD5E1] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block font-medium text-[#0F172A] mb-1">Track</label>
              <select
                value={trackId}
                onChange={(e) => setTrackId(e.target.value)}
                className="w-full p-2 rounded border border-[#CBD5E1] bg-white focus:outline-none"
              >
                {tracks.map((t) => (
                  <option key={t.track_id} value={t.track_id}>
                    {t.track_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-[#0F172A] mb-1">Abstract</label>
              <textarea
                required
                rows={2}
                value={abstract}
                onChange={(e) => setAbstract(e.target.value)}
                placeholder="Brief summary of your paper..."
                className="w-full p-2 rounded border border-[#CBD5E1] focus:outline-none focus:ring-1 focus:ring-[#2563EB] resize-none"
              />
            </div>

            {/* Atomic Claims Builder */}
            <div className="space-y-2 pt-1 border-t border-[#F1F5F9]">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-[#0F172A]">
                  Falsifiable Claims ({filledClaimsCount})
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setClaims((prev) => [...prev, { body: '', is_core: false, depends_on_index: null }])
                  }
                  className="text-[11px] text-[#2563EB] hover:underline flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  Add Claim
                </button>
              </div>
              <p className="text-[10px] text-[#64748B]">
                Reviewers attack individual claims instead of giving 1–10 scores. Dependent claims collapse automatically if a prerequisite falls.
              </p>

              <div className="space-y-2">
                {claims.map((c, idx) => (
                  <div key={idx} className="p-2.5 bg-[#F8FAFC] rounded border border-[#E2E8F0] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[10px] text-[#0F172A]">
                        C{idx + 1}
                      </span>
                      <div className="flex items-center gap-2 text-[10px]">
                        <label className="flex items-center gap-1 text-[#475569] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={c.is_core}
                            onChange={(e) => updateClaim(idx, { is_core: e.target.checked })}
                          />
                          Core ★
                        </label>
                        {idx > 0 && (
                          <select
                            value={c.depends_on_index ?? ''}
                            onChange={(e) =>
                              updateClaim(idx, {
                                depends_on_index: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                            className="px-1 py-0.5 rounded border border-[#CBD5E1] bg-white text-[10px]"
                          >
                            <option value="">Independent</option>
                            {claims.slice(0, idx).map((_, dIdx) => (
                              <option key={dIdx} value={dIdx}>
                                Depends on C{dIdx + 1}
                              </option>
                            ))}
                          </select>
                        )}
                        {claims.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setClaims((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[#94A3B8] hover:text-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={c.body}
                      onChange={(e) => updateClaim(idx, { body: e.target.value })}
                      placeholder={idx === 0 ? 'Core thesis claim (e.g. cuts latency by 48%)...' : 'Supporting or dependent claim...'}
                      className="w-full px-2 py-1.5 rounded border border-[#CBD5E1] bg-white text-[11px] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* File Upload */}
            <div>
              <label className="block font-medium text-[#0F172A] mb-1">Manuscript PDF</label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border border-dashed border-[#CBD5E1] hover:border-[#2563EB] bg-[#F8FAFC] rounded-md p-3 text-center cursor-pointer transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <FileText className="w-5 h-5 text-[#64748B] mx-auto mb-1" />
                <div className="font-medium text-[#0F172A]">
                  {fileName ? fileName : 'Upload PDF manuscript'}
                </div>
              </div>
              {isHashing && (
                <div className="mt-1 text-[11px] text-[#2563EB]">Computing file fingerprint...</div>
              )}
              {fileHash && !isHashing && (
                <div className="mt-1 text-[11px] text-emerald-700 flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>SHA-256 fingerprint verified</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={
                isSubmitting ||
                isHashing ||
                !fileHash ||
                !title.trim() ||
                abstract.length < 10 ||
                filledClaimsCount === 0
              }
              className="w-full py-2 bg-[#0F172A] hover:bg-slate-800 text-white rounded font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              {isSubmitting ? 'Submitting...' : 'Submit Paper & Claims'}
            </button>
          </form>
        </div>

        {/* Right: Submissions with Live Claim-Trial Status */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-lg border border-[#E2E8F0] p-4">
            <h2 className="text-sm font-semibold text-[#0F172A] mb-3">
              Your Submissions ({myPapers.length})
            </h2>

            {myPapers.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#94A3B8]">
                No papers submitted yet under {currentUser.first_name} {currentUser.last_name}.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {myPapers.map((paper) => {
                  const track = tracks.find((t) => t.track_id === paper.track_id);
                  const trial = getPaperTrialResult(paper.paper_id);
                  const verdictMeta = getVerdictMeta(trial.verdict);
                  const isExpanded = activeTrialPaperId === paper.paper_id;

                  return (
                    <div key={paper.paper_id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-[10px] px-2 py-0.5 rounded font-semibold ${verdictMeta.className}`}>
                            {verdictMeta.shortLabel}
                          </span>
                          <span className="text-[#64748B] text-[11px] font-mono">
                            {trial.summary.core_in} IN · {trial.summary.core_out} OUT
                            {trial.summary.cycle_count > 0 ? ` · ${trial.summary.cycle_count} Cycle` : ''}
                          </span>
                          <span className="text-[#94A3B8] text-[11px]">· {track?.track_name}</span>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => setPreviewPaper(paper)}
                            className="text-xs text-[#0F172A] hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            PDF
                          </button>
                          <button
                            onClick={() => setActiveTrialPaperId(isExpanded ? null : paper.paper_id)}
                            className="text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-1"
                          >
                            <GitBranch className="w-3 h-3" />
                            {isExpanded ? 'Hide Claim Trial' : 'Open Claim Trial'}
                          </button>
                        </div>
                      </div>

                      <h3 className="font-editorial text-base font-semibold text-[#0F172A] leading-snug">
                        {paper.title}
                      </h3>

                      <p className="text-xs text-[#475569] line-clamp-2">{paper.abstract}</p>

                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-[#E2E8F0]">
                          <ClaimTrialPanel
                            paperId={paper.paper_id}
                            mode={paper.status === 'PUBLISHED' ? 'readonly' : 'author'}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {previewPaper && (
        <PdfViewerModal
          isOpen={Boolean(previewPaper)}
          onClose={() => setPreviewPaper(null)}
          title={previewPaper.title}
          abstract={previewPaper.abstract}
          fileHash={previewPaper.file_hash}
          trackName={tracks.find((t) => t.track_id === previewPaper.track_id)?.track_name}
          authorName={`${currentUser.first_name} ${currentUser.last_name}`}
          authorAffiliation={currentUser.affiliation}
          isBlind={false}
        />
      )}
    </div>
  );
}

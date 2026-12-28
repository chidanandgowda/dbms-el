'use client';

import { useState, useEffect } from 'react';
import { Database, FileText, GitBranch } from 'lucide-react';
import { useAcademic } from '@/lib/store';
import { getVerdictMeta } from '@/lib/dung';
import { RawPayloadModal } from '@/components/RawPayloadModal';
import { ClaimTrialPanel } from '@/components/ClaimTrialPanel';
import { BlindReviewerPaper } from '@/types/database';

export default function ReviewerWorkspace() {
  const { currentUser, getBlindReviewerPapers, getPaperTrialResult } = useAcademic();
  const assignedPapers = getBlindReviewerPapers();

  const [selectedPaperId, setSelectedPaperId] = useState<string>(assignedPapers[0]?.paper_id || '');
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'trial' | 'manuscript'>('trial');

  useEffect(() => {
    if (!assignedPapers.some((p) => p.paper_id === selectedPaperId)) {
      setSelectedPaperId(assignedPapers[0]?.paper_id || '');
    }
  }, [currentUser.user_id, assignedPapers, selectedPaperId]);

  const selectedPaper: BlindReviewerPaper | null =
    assignedPapers.find((p) => p.paper_id === selectedPaperId) || null;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="border-b border-[#E2E8F0] pb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
              Reviewer Workspace
            </h1>
            <span className="badge-double-blind text-[10px] px-2 py-0.5 rounded font-medium">
              Double-Blind Claim Trial
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-0.5">
            No 1–10 scores. Challenge specific claims with formal, falsifiable attacks under Dung&apos;s argumentation semantics.
          </p>
        </div>

        <button
          onClick={() => setIsInspectorOpen(true)}
          disabled={!selectedPaper}
          className="text-xs text-[#475569] hover:text-[#0F172A] border border-[#CBD5E1] bg-white px-2.5 py-1.5 rounded-md flex items-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <Database className="w-3.5 h-3.5 text-indigo-600" />
          <span>Inspect DB Payload</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Assigned Papers */}
        <div className="lg:col-span-4 bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="p-3 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]">
            Assigned Papers ({assignedPapers.length})
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {assignedPapers.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#94A3B8]">
                No papers assigned to {currentUser.first_name} {currentUser.last_name}. Switch persona to Reviewer (Priya Sharma or Marcus Weber).
              </div>
            ) : (
              assignedPapers.map((paper) => {
                const isSelected = selectedPaper?.paper_id === paper.paper_id;
                const trial = getPaperTrialResult(paper.paper_id);
                const verdictMeta = getVerdictMeta(trial.verdict);

                return (
                  <div
                    key={paper.paper_id}
                    onClick={() => setSelectedPaperId(paper.paper_id)}
                    className={`p-3.5 cursor-pointer text-xs transition-colors ${
                      isSelected ? 'bg-indigo-50/50 border-l-4 border-indigo-600' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1 text-[10px]">
                      <span className="text-[#64748B] truncate">{paper.track_name}</span>
                      <span className={`px-1.5 py-0.5 rounded font-semibold shrink-0 ${verdictMeta.className}`}>
                        {verdictMeta.shortLabel}
                      </span>
                    </div>

                    <h3 className="font-editorial text-sm font-semibold text-[#0F172A] leading-snug line-clamp-2">
                      {paper.title}
                    </h3>

                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#94A3B8]">
                      <span>Author: ████████</span>
                      <span className="font-mono text-[#64748B]">
                        {trial.summary.core_in} IN / {trial.summary.core_out} OUT · {trial.summary.attack_count} Atk
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Claim-Trial Graph + Attack Composer (no sliders!) */}
        <div className="lg:col-span-8 space-y-4">
          {selectedPaper ? (
            <div className="bg-white rounded-lg border border-[#E2E8F0] p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3">
                <div className="min-w-0">
                  <h2 className="font-editorial text-lg font-semibold text-[#0F172A] leading-snug">
                    {selectedPaper.title}
                  </h2>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    {selectedPaper.track_name} · Author: <span className="font-mono">{selectedPaper.author_name}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded p-0.5 text-[11px] shrink-0">
                  <button
                    onClick={() => setActiveTab('trial')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1 font-medium transition-colors ${
                      activeTab === 'trial'
                        ? 'bg-[#0F172A] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <GitBranch className="w-3 h-3" />
                    Claim Trial
                  </button>
                  <button
                    onClick={() => setActiveTab('manuscript')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1 font-medium transition-colors ${
                      activeTab === 'manuscript'
                        ? 'bg-[#0F172A] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    Abstract
                  </button>
                </div>
              </div>

              {activeTab === 'trial' ? (
                <ClaimTrialPanel
                  paperId={selectedPaper.paper_id}
                  mode={selectedPaper.status === 'PUBLISHED' ? 'readonly' : 'reviewer'}
                />
              ) : (
                <div className="p-4 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0] space-y-2 text-xs text-[#334155] leading-relaxed">
                  <div className="font-semibold text-[#0F172A]">Abstract</div>
                  <p>{selectedPaper.abstract}</p>
                  <div className="pt-2 text-[10px] font-mono text-[#94A3B8]">
                    Double-blind active · Author identity omitted at SQL view layer (blind_reviewer_papers)
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-[#E2E8F0] p-12 text-center text-xs text-[#94A3B8]">
              Select an assigned manuscript to inspect and prosecute its Claim-Trial graph.
            </div>
          )}
        </div>
      </div>

      <RawPayloadModal
        paper={selectedPaper}
        isOpen={isInspectorOpen}
        onClose={() => setIsInspectorOpen(false)}
      />
    </div>
  );
}

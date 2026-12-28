'use client';

import { useState } from 'react';
import {
  Swords,
  Shield,
  GitBranch,
  Scissors,
  Flag,
  Gavel,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Plus,
  Send,
  ThumbsUp,
} from 'lucide-react';
import { useAcademic } from '@/lib/store';
import { ATTACK_CATEGORY_LABELS, getVerdictMeta } from '@/lib/dung';
import { AttackCategory, LabeledArgument } from '@/types/database';
import { ClaimTrialGraph } from './ClaimTrialGraph';

interface ClaimTrialPanelProps {
  paperId: string;
  mode?: 'author' | 'reviewer' | 'chair' | 'readonly';
}

type ActiveAction =
  | { type: 'ATTACK'; target: LabeledArgument }
  | { type: 'REBUT'; target: LabeledArgument }
  | { type: 'NARROW'; target: LabeledArgument }
  | { type: 'CONCEDE'; target: LabeledArgument }
  | { type: 'SUPPORT'; target: LabeledArgument }
  | null;

const ATTACK_CATEGORIES: AttackCategory[] = [
  'SCOPE_OVERREACH',
  'COUNTER_EXAMPLE',
  'MISSING_ASSUMPTION',
  'MATH_FLAW',
  'STALE_BASELINE',
  'METHOD_GAP',
];

export function ClaimTrialPanel({ paperId, mode = 'readonly' }: ClaimTrialPanelProps) {
  const {
    currentUser,
    getPaperTrialResult,
    fileAttack,
    fileRebuttal,
    narrowClaim,
    concedeClaim,
    addSupportNote,
    adjudicateCycle,
    addClaim,
  } = useAcademic();

  const trial = getPaperTrialResult(paperId);
  const verdictMeta = getVerdictMeta(trial.verdict);

  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [selectedArgId, setSelectedArgId] = useState<string | null>(trial.nodes[0]?.arg_id || null);
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);
  const [actionBody, setActionBody] = useState('');
  const [attackCategory, setAttackCategory] = useState<AttackCategory>('COUNTER_EXAMPLE');
  const [isBusy, setIsBusy] = useState(false);

  // Cycle adjudication state (Chair)
  const [rulingRationale, setRulingRationale] = useState('');

  // Add Claim form (Author)
  const [showAddClaim, setShowAddClaim] = useState(false);
  const [newClaimBody, setNewClaimBody] = useState('');
  const [newClaimCore, setNewClaimCore] = useState(false);
  const [newClaimDep, setNewClaimDep] = useState('');

  const activeClaims = trial.nodes.filter(
    (n) => (n.kind === 'CLAIM' || n.kind === 'NARROWING') && n.label !== 'SUPERSEDED'
  );

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAction || actionBody.trim().length < 5) return;

    setIsBusy(true);
    try {
      if (activeAction.type === 'ATTACK') {
        await fileAttack({
          paper_id: paperId,
          target_arg_id: activeAction.target.arg_id,
          category: attackCategory,
          body: actionBody,
        });
      } else if (activeAction.type === 'REBUT') {
        await fileRebuttal({
          paper_id: paperId,
          target_arg_id: activeAction.target.arg_id,
          body: actionBody,
        });
      } else if (activeAction.type === 'NARROW') {
        await narrowClaim({
          paper_id: paperId,
          original_claim_id: activeAction.target.arg_id,
          narrowed_body: actionBody,
        });
      } else if (activeAction.type === 'CONCEDE') {
        await concedeClaim({
          paper_id: paperId,
          target_arg_id: activeAction.target.arg_id,
          note: actionBody,
        });
      } else if (activeAction.type === 'SUPPORT') {
        await addSupportNote({
          paper_id: paperId,
          target_arg_id: activeAction.target.arg_id,
          body: actionBody,
        });
      }
      setActiveAction(null);
      setActionBody('');
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newClaimBody.trim().length < 8) return;
    setIsBusy(true);
    try {
      await addClaim({
        paper_id: paperId,
        body: newClaimBody,
        is_core: newClaimCore,
        depends_on_id: newClaimDep || null,
      });
      setNewClaimBody('');
      setNewClaimDep('');
      setShowAddClaim(false);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRuleCycle = async (winnerId: string, loserId: string) => {
    setIsBusy(true);
    try {
      await adjudicateCycle({
        paper_id: paperId,
        winning_arg_id: winnerId,
        losing_arg_id: loserId,
        rationale:
          rulingRationale.trim() || 'Chair evaluated underlying proof artifact and broke the mutual-attack deadlock.',
      });
      setRulingRationale('');
    } finally {
      setIsBusy(false);
    }
  };

  const openAction = (type: NonNullable<ActiveAction>['type'], target: LabeledArgument) => {
    setActiveAction({ type, target });
    if (type === 'NARROW') {
      setActionBody(`Scoped claim: ${target.body}`);
    } else {
      setActionBody('');
    }
  };

  const getBadgeStyle = (label: LabeledArgument['label']) => {
    if (label === 'IN') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (label === 'OUT') return 'bg-rose-50 text-rose-700 border-rose-200';
    if (label === 'UNDECIDED') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-blue-50 text-blue-700 border-blue-200';
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Live Verdict Strip */}
      <div className="p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${verdictMeta.className}`}>
            {verdictMeta.label}
          </span>
          <span className="text-[11px] font-mono text-[#475569]">
            Core: <strong className="text-emerald-700">{trial.summary.core_in} IN</strong> /{' '}
            <strong className="text-rose-700">{trial.summary.core_out} OUT</strong>
            {trial.summary.narrowed_count > 0 && (
              <>
                {' '}
                · <strong className="text-blue-700">{trial.summary.narrowed_count} Narrowed</strong>
              </>
            )}
            {trial.summary.cycle_count > 0 && (
              <>
                {' '}
                · <strong className="text-amber-700">{trial.summary.cycle_count} Cycle</strong>
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-white border border-[#E2E8F0] rounded p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setView('graph')}
            className={`px-2 py-0.5 rounded flex items-center gap-1 font-medium transition-colors ${
              view === 'graph' ? 'bg-[#0F172A] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <GitBranch className="w-3 h-3" />
            Graph
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={`px-2 py-0.5 rounded font-medium transition-colors ${
              view === 'list' ? 'bg-[#0F172A] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Nodes ({trial.nodes.length})
          </button>
        </div>
      </div>

      {/* Chair Cycle Adjudication Alert */}
      {trial.cycle_arg_ids.length > 0 && (
        <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50/90 space-y-2.5">
          <div className="flex items-start gap-2 text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-xs">
                Unresolved Mutual-Attack Cycle Detected ({trial.cycles.map((c) => c.join(' ↔ ')).join(', ')})
              </div>
              <p className="text-[11px] text-amber-900/80 mt-0.5">
                Grounded semantics leaves cyclic arguments <code className="font-mono">UNDECIDED</code>. Publication is blocked until a Track Chair inserts a tie-breaking <code className="font-mono">RULING</code> node.
              </p>
            </div>
          </div>

          {mode === 'chair' && currentUser.role === 'CHAIR' && (
            <div className="space-y-2 pt-2 border-t border-amber-200/80">
              <input
                type="text"
                value={rulingRationale}
                onChange={(e) => setRulingRationale(e.target.value)}
                placeholder="Optional Chair rationale for breaking the deadlock..."
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {trial.cycle_arg_ids.map((cycle, idx) => {
                if (cycle.length < 2) return null;
                const a = trial.nodes.find((n) => n.arg_id === cycle[0]);
                const b = trial.nodes.find((n) => n.arg_id === cycle[1]);
                if (!a || !b) return null;
                return (
                  <div key={idx} className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRuleCycle(a.arg_id, b.arg_id)}
                      className="px-3 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded text-[11px] font-medium flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Gavel className="w-3 h-3" />
                      Uphold {a.code} (Defeat {b.code})
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRuleCycle(b.arg_id, a.arg_id)}
                      className="px-3 py-1.5 bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 rounded text-[11px] font-medium flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Gavel className="w-3 h-3" />
                      Uphold {b.code} (Defeat {a.code})
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Interactive Graph View */}
      {view === 'graph' && (
        <ClaimTrialGraph
          trial={trial}
          selectedArgId={selectedArgId}
          onSelectArg={(arg) => setSelectedArgId(arg.arg_id)}
          compact={mode === 'readonly'}
        />
      )}

      {/* Inline Action Composer (Attack / Rebut / Narrow / Concede / Support) */}
      {activeAction && (
        <form
          onSubmit={handleActionSubmit}
          className="p-3.5 rounded-lg border border-indigo-200 bg-indigo-50/50 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-xs text-indigo-950 flex items-center gap-1.5">
              {activeAction.type === 'ATTACK' && <Swords className="w-3.5 h-3.5 text-rose-600" />}
              {activeAction.type === 'REBUT' && <Shield className="w-3.5 h-3.5 text-indigo-600" />}
              {activeAction.type === 'NARROW' && <Scissors className="w-3.5 h-3.5 text-blue-600" />}
              {activeAction.type === 'CONCEDE' && <Flag className="w-3.5 h-3.5 text-slate-600" />}
              {activeAction.type === 'SUPPORT' && <ThumbsUp className="w-3.5 h-3.5 text-emerald-600" />}
              {activeAction.type === 'ATTACK' && `File Formal Attack on ${activeAction.target.code}`}
              {activeAction.type === 'REBUT' && `Rebut Argument ${activeAction.target.code}`}
              {activeAction.type === 'NARROW' && `Narrow Scope of ${activeAction.target.code} → ${activeAction.target.code}'`}
              {activeAction.type === 'CONCEDE' && `Formally Concede ${activeAction.target.code}`}
              {activeAction.type === 'SUPPORT' && `Add Supporting Evidence for ${activeAction.target.code}`}
            </span>
            <button
              type="button"
              onClick={() => setActiveAction(null)}
              className="text-[11px] text-[#64748B] hover:text-[#0F172A]"
            >
              Cancel
            </button>
          </div>

          {activeAction.type === 'ATTACK' && (
            <div className="flex flex-wrap gap-1.5">
              {ATTACK_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAttackCategory(cat)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                    attackCategory === cat
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-rose-300'
                  }`}
                >
                  {ATTACK_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          )}

          <textarea
            rows={2}
            required
            value={actionBody}
            onChange={(e) => setActionBody(e.target.value)}
            placeholder={
              activeAction.type === 'ATTACK'
                ? 'State a concrete, falsifiable flaw or counter-example...'
                : activeAction.type === 'NARROW'
                ? 'Write the strictly narrower claim supported by your actual experiments...'
                : activeAction.type === 'REBUT'
                ? 'Refute this attack with proof, section reference, or experimental evidence...'
                : 'Enter note...'
            }
            className="w-full p-2 rounded border border-[#CBD5E1] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isBusy || actionBody.trim().length < 5}
              className="px-3 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded text-[11px] font-medium flex items-center gap-1 disabled:opacity-50"
            >
              <Send className="w-3 h-3" />
              {isBusy ? 'Computing...' : 'Commit to Graph & Re-Solve'}
            </button>
          </div>
        </form>
      )}

      {/* Structured Node List (with role actions) */}
      <div className="space-y-2">
        {trial.nodes.map((node) => {
          const isClaim = node.kind === 'CLAIM' || node.kind === 'NARROWING';
          const isAttack = node.kind === 'ATTACK';
          const isSelected = selectedArgId === node.arg_id;
          const isSuperseded = node.label === 'SUPERSEDED';

          const deps = trial.edges
            .filter((e) => e.edge_type === 'DEPENDS_ON' && e.from_arg_id === node.arg_id)
            .map((e) => trial.nodes.find((n) => n.arg_id === e.to_arg_id)?.code)
            .filter(Boolean);

          const targets = trial.edges
            .filter((e) => (e.edge_type === 'ATTACKS' || e.edge_type === 'REFINES') && e.from_arg_id === node.arg_id)
            .map((e) => ({
              type: e.edge_type,
              code: trial.nodes.find((n) => n.arg_id === e.to_arg_id)?.code,
            }))
            .filter((t) => Boolean(t.code));

          return (
            <div
              key={node.arg_id}
              onClick={() => setSelectedArgId(node.arg_id)}
              className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#0F172A] bg-white shadow-xs'
                  : 'border-[#E2E8F0] bg-white hover:border-slate-300'
              } ${isSuperseded ? 'opacity-70' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono font-bold text-[#0F172A] bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">
                    {node.code}
                    {node.is_core && isClaim ? ' ★' : ''}
                  </span>
                  <span className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${getBadgeStyle(node.label)}`}>
                    {node.label === 'SUPERSEDED' ? 'NARROWED' : node.label}
                  </span>
                  <span className="text-[10px] font-mono text-[#64748B] uppercase">
                    {node.kind}
                  </span>
                  {node.category && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-100 font-medium">
                      {ATTACK_CATEGORY_LABELS[node.category] || node.category}
                    </span>
                  )}
                  {targets.map((t, i) => (
                    <span key={i} className="text-[10px] font-mono text-[#64748B]">
                      → {t.type === 'REFINES' ? 'refines' : 'attacks'} <strong>{t.code}</strong>
                    </span>
                  ))}
                  {deps.length > 0 && (
                    <span className="text-[10px] font-mono text-[#64748B]">
                      (depends on {deps.join(', ')})
                    </span>
                  )}
                </div>

                <span className="text-[10px] font-mono text-[#94A3B8]">
                  {node.display_name}
                </span>
              </div>

              <p className={`text-xs leading-relaxed ${isSuperseded ? 'line-through text-[#64748B]' : 'text-[#1E293B]'}`}>
                {node.body}
              </p>

              <div className="mt-2 pt-1.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-[#64748B] flex items-center gap-1">
                  {node.label === 'IN' ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                  ) : node.label === 'OUT' ? (
                    <XCircle className="w-3 h-3 text-rose-600 shrink-0" />
                  ) : node.label === 'UNDECIDED' ? (
                    <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                  ) : (
                    <Scissors className="w-3 h-3 text-blue-600 shrink-0" />
                  )}
                  {node.reason}
                </span>

                {/* Role-aware actions */}
                {mode !== 'readonly' && !isSuperseded && node.kind !== 'SUPPORT' && node.kind !== 'CONCESSION' && node.kind !== 'RULING' && (
                  <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {(mode === 'reviewer' || mode === 'chair') && (isClaim || node.kind === 'REBUTTAL') && (
                      <button
                        type="button"
                        onClick={() => openAction('ATTACK', node)}
                        className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[10px] font-medium flex items-center gap-1"
                      >
                        <Swords className="w-2.5 h-2.5" />
                        Attack
                      </button>
                    )}

                    {mode === 'reviewer' && isClaim && (
                      <button
                        type="button"
                        onClick={() => openAction('SUPPORT', node)}
                        className="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[10px] font-medium flex items-center gap-1"
                      >
                        <ThumbsUp className="w-2.5 h-2.5" />
                        Support
                      </button>
                    )}

                    {(mode === 'author' || mode === 'chair') && isAttack && (
                      <button
                        type="button"
                        onClick={() => openAction('REBUT', node)}
                        className="px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[10px] font-medium flex items-center gap-1"
                      >
                        <Shield className="w-2.5 h-2.5" />
                        Rebut
                      </button>
                    )}

                    {mode === 'author' && isClaim && (
                      <>
                        <button
                          type="button"
                          onClick={() => openAction('NARROW', node)}
                          className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[10px] font-medium flex items-center gap-1"
                        >
                          <Scissors className="w-2.5 h-2.5" />
                          Narrow Scope
                        </button>
                        {node.label === 'OUT' && (
                          <button
                            type="button"
                            onClick={() => openAction('CONCEDE', node)}
                            className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded text-[10px] font-medium flex items-center gap-1"
                          >
                            <Flag className="w-2.5 h-2.5" />
                            Concede
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Author: Add new falsifiable claim */}
      {mode === 'author' && (
        <div className="pt-1">
          {!showAddClaim ? (
            <button
              type="button"
              onClick={() => setShowAddClaim(true)}
              className="text-[11px] font-medium text-[#2563EB] hover:underline flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Register Additional Claim Node
            </button>
          ) : (
            <form onSubmit={handleAddClaim} className="p-3 bg-slate-50 border border-[#E2E8F0] rounded-lg space-y-2">
              <textarea
                rows={2}
                required
                value={newClaimBody}
                onChange={(e) => setNewClaimBody(e.target.value)}
                placeholder="State a falsifiable empirical or theoretical claim..."
                className="w-full p-2 rounded border border-[#CBD5E1] bg-white text-xs resize-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={newClaimCore}
                      onChange={(e) => setNewClaimCore(e.target.checked)}
                    />
                    Core Claim (★)
                  </label>
                  <select
                    value={newClaimDep}
                    onChange={(e) => setNewClaimDep(e.target.value)}
                    className="px-2 py-1 rounded border border-[#CBD5E1] bg-white text-[11px]"
                  >
                    <option value="">No prerequisite</option>
                    {activeClaims.map((c) => (
                      <option key={c.arg_id} value={c.arg_id}>
                        Depends on {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddClaim(false)}
                    className="text-[#64748B] hover:text-[#0F172A]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy || newClaimBody.trim().length < 8}
                    className="px-3 py-1 bg-[#0F172A] text-white rounded font-medium disabled:opacity-50"
                  >
                    Add Claim
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

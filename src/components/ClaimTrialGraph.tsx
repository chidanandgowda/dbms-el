'use client';

import { useState, useEffect, useMemo } from 'react';
import { Play, Pause, RotateCcw, SkipForward, CheckCircle2, XCircle, AlertTriangle, GitBranch } from 'lucide-react';
import { DungLabel, LabeledArgument, PaperTrialResult } from '@/types/database';

interface ClaimTrialGraphProps {
  trial: PaperTrialResult;
  selectedArgId?: string | null;
  onSelectArg?: (arg: LabeledArgument) => void;
  compact?: boolean;
}

interface PositionedNode {
  arg: LabeledArgument;
  x: number;
  y: number;
  col: number;
}

const NODE_W = 148;
const NODE_H = 68;
const COL_GAP = 196;
const ROW_GAP = 92;
const PAD_X = 24;
const PAD_Y = 26;

function getColumnForKind(kind: LabeledArgument['kind'], isSuperseded: boolean): number {
  if (isSuperseded) return 0;
  switch (kind) {
    case 'CLAIM':
      return 0;
    case 'NARROWING':
      return 1;
    case 'ATTACK':
      return 2;
    case 'REBUTTAL':
      return 3;
    case 'RULING':
      return 4;
    case 'CONCESSION':
    case 'SUPPORT':
      return 1;
  }
}

function getLabelStyles(label: DungLabel | 'PENDING'): {
  fill: string;
  stroke: string;
  badgeBg: string;
  badgeText: string;
  text: string;
} {
  switch (label) {
    case 'IN':
      return {
        fill: '#ECFDF5',
        stroke: '#059669',
        badgeBg: '#059669',
        badgeText: '#FFFFFF',
        text: '#065F46',
      };
    case 'OUT':
      return {
        fill: '#FEF2F2',
        stroke: '#DC2626',
        badgeBg: '#DC2626',
        badgeText: '#FFFFFF',
        text: '#991B1B',
      };
    case 'UNDECIDED':
      return {
        fill: '#FFFBEB',
        stroke: '#D97706',
        badgeBg: '#D97706',
        badgeText: '#FFFFFF',
        text: '#92400E',
      };
    case 'SUPERSEDED':
      return {
        fill: '#EFF6FF',
        stroke: '#3B82F6',
        badgeBg: '#2563EB',
        badgeText: '#FFFFFF',
        text: '#1E40AF',
      };
    case 'PENDING':
      return {
        fill: '#F8FAFC',
        stroke: '#CBD5E1',
        badgeBg: '#94A3B8',
        badgeText: '#FFFFFF',
        text: '#475569',
      };
  }
}

export function ClaimTrialGraph({
  trial,
  selectedArgId,
  onSelectArg,
  compact = false,
}: ClaimTrialGraphProps) {
  // activeRound: null = final fixpoint (all rounds shown), 0 = initial unlabeled, 1..N = step-by-step replay
  const [activeRound, setActiveRound] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const maxRound = trial.steps.length;

  useEffect(() => {
    setActiveRound(null);
    setIsPlaying(false);
  }, [trial.paper_id, maxRound]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setActiveRound((prev) => {
        const next = prev === null ? 0 : prev + 1;
        if (next >= maxRound) {
          setIsPlaying(false);
          return null;
        }
        return next;
      });
    }, 1100);
    return () => clearInterval(timer);
  }, [isPlaying, maxRound]);

  const { positioned, posMap, svgWidth, svgHeight, visibleEdges } = useMemo(() => {
    const graphNodes = trial.nodes.filter((n) => n.kind !== 'SUPPORT' && n.kind !== 'CONCESSION');

    // Pack columns densely so there are no empty gaps when e.g. no NARROWING or RULING exists
    const rawCols = new Map<number, LabeledArgument[]>();
    for (const node of graphNodes) {
      const c = getColumnForKind(node.kind, node.label === 'SUPERSEDED');
      const list = rawCols.get(c) || [];
      list.push(node);
      rawCols.set(c, list);
    }

    const sortedColKeys = [...rawCols.keys()].sort((a, b) => a - b);
    const colIndexMap = new Map<number, number>();
    sortedColKeys.forEach((k, idx) => colIndexMap.set(k, idx));

    const maxRows = Math.max(1, ...sortedColKeys.map((k) => rawCols.get(k)!.length));
    const positionedList: PositionedNode[] = [];
    const map = new Map<string, PositionedNode>();

    for (const rawKey of sortedColKeys) {
      const colIdx = colIndexMap.get(rawKey)!;
      const list = rawCols.get(rawKey)!;
      const colHeight = (list.length - 1) * ROW_GAP + NODE_H;
      const totalHeight = (maxRows - 1) * ROW_GAP + NODE_H;
      const startY = PAD_Y + (totalHeight - colHeight) / 2;

      list.forEach((arg, rowIdx) => {
        const pn: PositionedNode = {
          arg,
          x: PAD_X + colIdx * COL_GAP,
          y: startY + rowIdx * ROW_GAP,
          col: colIdx,
        };
        positionedList.push(pn);
        map.set(arg.arg_id, pn);
      });
    }

    const w = Math.max(380, PAD_X * 2 + Math.max(1, sortedColKeys.length - 1) * COL_GAP + NODE_W);
    const h = Math.max(180, PAD_Y * 2 + (maxRows - 1) * ROW_GAP + NODE_H + 16);

    const edges = trial.edges.filter((e) => map.has(e.from_arg_id) && map.has(e.to_arg_id));

    return { positioned: positionedList, posMap: map, svgWidth: w, svgHeight: h, visibleEdges: edges };
  }, [trial.nodes, trial.edges]);

  const getDisplayLabel = (arg: LabeledArgument): DungLabel | 'PENDING' => {
    if (arg.label === 'SUPERSEDED') return 'SUPERSEDED';
    if (activeRound === null) return arg.label;
    if (arg.round === 0) return arg.label;
    return arg.round <= activeRound ? arg.label : 'PENDING';
  };

  const currentStep =
    activeRound !== null && activeRound > 0 ? trial.steps[activeRound - 1] || null : null;

  const selectedNode = useMemo(
    () => trial.nodes.find((n) => n.arg_id === selectedArgId) || null,
    [trial.nodes, selectedArgId]
  );

  const cycleEdgeSet = useMemo(() => {
    const s = new Set<string>();
    for (const cycle of trial.cycle_arg_ids) {
      for (let i = 0; i < cycle.length; i++) {
        const from = cycle[i];
        const to = cycle[(i + 1) % cycle.length];
        s.add(`${from}->${to}`);
      }
    }
    return s;
  }, [trial.cycle_arg_ids]);

  const handlePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      setActiveRound(0);
      setIsPlaying(true);
    }
  };

  const handleStep = () => {
    setIsPlaying(false);
    setActiveRound((prev) => {
      if (prev === null) return maxRound > 0 ? 1 : null;
      if (prev >= maxRound) return null;
      return prev + 1;
    });
  };

  return (
    <div className="bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
      {/* Toolbar */}
      <div className="px-3.5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 font-medium text-[#0F172A]">
          <GitBranch className="w-3.5 h-3.5 text-indigo-600" />
          <span>Dung Grounded-Semantics Graph</span>
          <span className="font-mono text-[10px] text-[#64748B]">
            {activeRound === null
              ? `Fixpoint (${maxRound} rounds)`
              : activeRound === 0
              ? 'Round 0 (Unlabeled)'
              : `Round ${activeRound} / ${maxRound}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {maxRound > 0 && (
            <>
              <button
                type="button"
                onClick={handlePlay}
                className="px-2 py-1 bg-[#0F172A] hover:bg-slate-800 text-white rounded flex items-center gap-1 text-[10px] font-medium transition-colors"
                title="Animate fixed-point solver round by round"
              >
                {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {isPlaying ? 'Pause' : 'Play Trace'}
              </button>
              <button
                type="button"
                onClick={handleStep}
                className="px-2 py-1 bg-white border border-[#CBD5E1] hover:bg-slate-100 text-[#0F172A] rounded flex items-center gap-1 text-[10px] transition-colors"
              >
                <SkipForward className="w-3 h-3" />
                Step
              </button>
              {activeRound !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setActiveRound(null);
                  }}
                  className="px-2 py-1 bg-white border border-[#CBD5E1] hover:bg-slate-100 text-[#475569] rounded flex items-center gap-1 text-[10px]"
                  title="Jump to final fixpoint"
                >
                  <RotateCcw className="w-3 h-3" />
                  Final
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Live Step Narration Strip */}
      {currentStep && (
        <div className="px-3.5 py-2 bg-indigo-50 border-b border-indigo-100 text-[11px] text-indigo-950 flex flex-wrap items-center gap-2">
          <span className="font-mono font-bold text-indigo-700">{currentStep.summary}:</span>
          {currentStep.changes.map((ch) => (
            <span
              key={ch.arg_id}
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-medium ${
                ch.label === 'IN'
                  ? 'bg-emerald-100 text-emerald-800'
                  : ch.label === 'OUT'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {ch.code}→{ch.label}
              {ch.defeated_by_dependency ? ' (domino)' : ''}
            </span>
          ))}
        </div>
      )}

      {/* SVG Canvas */}
      <div className={`overflow-x-auto bg-[#FAFCFF] ${compact ? 'py-1' : 'py-2'}`}>
        <svg
          width="100%"
          height={compact ? Math.min(svgHeight, 260) : svgHeight}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="mx-auto block select-none"
          style={{ minWidth: Math.min(svgWidth, 560) }}
        >
          <defs>
            <marker id="arrow-attack" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#DC2626" />
            </marker>
            <marker id="arrow-cycle" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#D97706" />
            </marker>
            <marker id="arrow-depend" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#64748B" />
            </marker>
            <marker id="arrow-refine" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill="#2563EB" />
            </marker>
          </defs>

          {/* Edges */}
          {visibleEdges.map((edge) => {
            const from = posMap.get(edge.from_arg_id)!;
            const to = posMap.get(edge.to_arg_id)!;
            const isCycle =
              edge.edge_type === 'ATTACKS' && cycleEdgeSet.has(`${edge.from_arg_id}->${edge.to_arg_id}`);

            // Anchor left/right edges smartly based on relative column
            let x1 = from.x;
            let y1 = from.y + NODE_H / 2;
            let x2 = to.x + NODE_W;
            let y2 = to.y + NODE_H / 2;
            let path = '';

            if (from.col < to.col) {
              x1 = from.x + NODE_W;
              x2 = to.x;
              const dx = Math.abs(x2 - x1) * 0.45;
              path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
            } else if (from.col > to.col) {
              const offset = isCycle ? (from.y < to.y ? -14 : 14) : 0;
              const dx = Math.abs(x1 - x2) * 0.45;
              path = `M ${x1} ${y1 + offset} C ${x1 - dx} ${y1 + offset}, ${x2 + dx} ${y2 + offset}, ${x2} ${y2 + offset}`;
            } else {
              // Same column (e.g., C3 DEPENDS_ON C1 or mutual attack in same col)
              const startX = from.x + NODE_W / 2;
              const sideOffset = from.y > to.y ? -42 : 42;
              const startY = from.y > to.y ? from.y : from.y + NODE_H;
              const endY = from.y > to.y ? to.y + NODE_H : to.y;
              if (isCycle) {
                const arcX = from.x + NODE_W + 34;
                const arcXLeft = from.x - 34;
                const useRight = from.y < to.y;
                const cx = useRight ? arcX : arcXLeft;
                x1 = useRight ? from.x + NODE_W : from.x;
                x2 = useRight ? to.x + NODE_W : to.x;
                path = `M ${x1} ${from.y + NODE_H / 2} C ${cx} ${from.y + NODE_H / 2}, ${cx} ${to.y + NODE_H / 2}, ${x2} ${to.y + NODE_H / 2}`;
              } else {
                path = `M ${startX} ${startY} C ${startX + sideOffset} ${(startY + endY) / 2}, ${startX + sideOffset} ${(startY + endY) / 2}, ${startX} ${endY}`;
              }
            }

            const stroke = isCycle
              ? '#D97706'
              : edge.edge_type === 'ATTACKS'
              ? '#DC2626'
              : edge.edge_type === 'REFINES'
              ? '#2563EB'
              : '#64748B';

            const dash =
              edge.edge_type === 'DEPENDS_ON'
                ? '5 4'
                : edge.edge_type === 'REFINES'
                ? '3 3'
                : undefined;

            const markerEnd = isCycle
              ? 'url(#arrow-cycle)'
              : edge.edge_type === 'ATTACKS'
              ? 'url(#arrow-attack)'
              : edge.edge_type === 'REFINES'
              ? 'url(#arrow-refine)'
              : 'url(#arrow-depend)';

            return (
              <path
                key={edge.edge_id}
                d={path}
                fill="none"
                stroke={stroke}
                strokeWidth={isCycle ? 2.2 : edge.edge_type === 'ATTACKS' ? 1.8 : 1.4}
                strokeDasharray={dash}
                markerEnd={markerEnd}
                opacity={0.85}
              />
            );
          })}

          {/* Nodes */}
          {positioned.map(({ arg, x, y }) => {
            const displayLabel = getDisplayLabel(arg);
            const styles = getLabelStyles(displayLabel);
            const isSelected = selectedArgId === arg.arg_id;
            const snippet = arg.body.length > 46 ? `${arg.body.slice(0, 46)}…` : arg.body;
            const isClaim = arg.kind === 'CLAIM' || arg.kind === 'NARROWING';

            return (
              <g
                key={arg.arg_id}
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectArg?.(arg)}
                className="cursor-pointer transition-opacity"
              >
                {isSelected && (
                  <rect
                    x={-3}
                    y={-3}
                    width={NODE_W + 6}
                    height={NODE_H + 6}
                    rx={10}
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth={2}
                  />
                )}
                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx={8}
                  fill={styles.fill}
                  stroke={styles.stroke}
                  strokeWidth={arg.is_core && isClaim ? 2.2 : 1.4}
                  strokeDasharray={displayLabel === 'SUPERSEDED' ? '4 3' : undefined}
                />

                {/* Code + Core badge */}
                <text x={9} y={18} fontSize={11} fontWeight={700} fontFamily="monospace" fill="#0F172A">
                  {arg.code}
                  {arg.is_core && isClaim ? ' ★' : ''}
                </text>

                {/* Status pill */}
                <rect x={NODE_W - 62} y={7} width={54} height={15} rx={4} fill={styles.badgeBg} />
                <text
                  x={NODE_W - 35}
                  y={17.5}
                  fontSize={7.5}
                  fontWeight={700}
                  fontFamily="monospace"
                  fill={styles.badgeText}
                  textAnchor="middle"
                >
                  {displayLabel === 'SUPERSEDED' ? 'NARROW' : displayLabel === 'UNDECIDED' ? 'CYCLE' : displayLabel}
                </text>

                {/* Kind label */}
                <text x={9} y={31} fontSize={8} fontFamily="monospace" fill={styles.text} opacity={0.85}>
                  {arg.kind}
                  {arg.category ? ` · ${arg.category.replace(/_/g, ' ').slice(0, 14)}` : ''}
                </text>

                {/* Wrapped short snippet using foreignObject for clean typography */}
                <foreignObject x={8} y={35} width={NODE_W - 16} height={29}>
                  <div
                    style={{
                      fontSize: '8.5px',
                      lineHeight: '1.25',
                      color: '#334155',
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                    }}
                  >
                    {snippet}
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend + Selected Node Reason Strip */}
      <div className="px-3.5 py-2 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64748B]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> IN (Undefeated)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" /> OUT (Defeated)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" /> UNDECIDED (Cycle)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 border-t-2 border-dashed border-slate-500 inline-block" /> Depends On
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 border-t-2 border-rose-500 inline-block" /> Attacks
          </span>
          <span>★ Core Claim</span>
        </div>

        {selectedNode && (
          <div className="flex items-center gap-1.5 text-[#0F172A] font-medium">
            {selectedNode.label === 'IN' ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            ) : selectedNode.label === 'OUT' ? (
              <XCircle className="w-3 h-3 text-rose-600" />
            ) : (
              <AlertTriangle className="w-3 h-3 text-amber-600" />
            )}
            <span className="font-mono">{selectedNode.code}:</span>
            <span className="text-[#475569]">{selectedNode.reason}</span>
          </div>
        )}
      </div>
    </div>
  );
}

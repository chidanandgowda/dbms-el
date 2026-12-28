import {
  ArgumentEdge,
  BlindArgumentNode,
  DungLabel,
  LabeledArgument,
  PaperTrialResult,
  SolverStep,
  SolverStepChange,
  TrialVerdict,
  VerdictSummary,
} from '@/types/database';
import { computeSHA256 } from './crypto';

/**
 * Resolves a node through any chain of REFINES edges to its latest active refinement.
 * E.g., if C1' REFINES C1, then resolveRefinement(C1) -> C1'.
 */
function buildRefinementMap(nodes: BlindArgumentNode[], edges: ArgumentEdge[]): Map<string, string> {
  const refinedBy = new Map<string, string>();
  const nodeIds = new Set(nodes.map((n) => n.arg_id));

  // Sort edges chronologically so the newest refinement wins if refined multiple times
  const refineEdges = [...edges]
    .filter((e) => e.edge_type === 'REFINES' && nodeIds.has(e.from_arg_id) && nodeIds.has(e.to_arg_id))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  for (const edge of refineEdges) {
    refinedBy.set(edge.to_arg_id, edge.from_arg_id);
  }

  // Also honor narrowed_from_id if edge wasn't explicitly duplicated
  const sortedNodes = [...nodes].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  for (const node of sortedNodes) {
    if (node.narrowed_from_id && nodeIds.has(node.narrowed_from_id) && !refinedBy.has(node.narrowed_from_id)) {
      refinedBy.set(node.narrowed_from_id, node.arg_id);
    }
  }

  return refinedBy;
}

function followRefinementChain(id: string, refinedBy: Map<string, string>): string {
  let current = id;
  const visited = new Set<string>([current]);
  while (refinedBy.has(current)) {
    const next = refinedBy.get(current)!;
    if (visited.has(next)) break; // cycle guard
    visited.add(next);
    current = next;
  }
  return current;
}

/**
 * Detects elementary directed cycles among remaining UNDECIDED nodes using DFS.
 */
function findAttackCycles(
  undecidedIds: Set<string>,
  attackOutMap: Map<string, string[]>,
  codeMap: Map<string, string>
): { cycleIds: string[][]; cycleCodes: string[][] } {
  const seenSignatures = new Set<string>();
  const cycleIds: string[][] = [];
  const cycleCodes: string[][] = [];

  const nodes = [...undecidedIds].sort();

  const dfs = (start: string, current: string, path: string[], visitedInPath: Set<string>) => {
    const neighbors = attackOutMap.get(current) || [];
    for (const next of neighbors) {
      if (!undecidedIds.has(next)) continue;
      if (next === start && path.length >= 2) {
        // Canonical rotation to avoid duplicate listings of the same cycle
        const minNode = [...path].sort()[0];
        const minIdx = path.indexOf(minNode);
        const canonical = [...path.slice(minIdx), ...path.slice(0, minIdx)];
        const sig = canonical.join('->');
        if (!seenSignatures.has(sig)) {
          seenSignatures.add(sig);
          cycleIds.push(canonical);
          cycleCodes.push(canonical.map((id) => codeMap.get(id) || id.slice(0, 4)));
        }
      } else if (!visitedInPath.has(next) && path.length < 8) {
        visitedInPath.add(next);
        path.push(next);
        dfs(start, next, path, visitedInPath);
        path.pop();
        visitedInPath.delete(next);
      }
    }
  };

  for (const id of nodes) {
    dfs(id, id, [id], new Set([id]));
  }

  return { cycleIds, cycleCodes };
}

/**
 * Formal Claim-Trial Engine:
 * Computes Caminada's Grounded Labeling (IN / OUT / UNDECIDED) for Dung's Abstract
 * Argumentation Framework extended with:
 *   1. REFINES / NARROWING (author narrows a defeated broad claim into a qualified one)
 *   2. DEPENDS_ON premise defeat (ASPIC+-style domino collapse when a prerequisite falls)
 *   3. Step-by-step trace so the UI can replay each fixed-point iteration live
 */
export function solveGroundedSemantics(
  paperId: string,
  nodes: BlindArgumentNode[],
  edges: ArgumentEdge[]
): PaperTrialResult {
  const paperNodes = nodes
    .filter((n) => n.paper_id === paperId)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const paperEdges = edges.filter((e) => e.paper_id === paperId);

  const nodeMap = new Map<string, BlindArgumentNode>();
  const codeMap = new Map<string, string>();
  for (const n of paperNodes) {
    nodeMap.set(n.arg_id, n);
    codeMap.set(n.arg_id, n.code);
  }

  const refinedBy = buildRefinementMap(paperNodes, paperEdges);

  // Annotation-only nodes (CONCESSION / SUPPORT) do not enter the attack graph
  const isAnnotation = (n: BlindArgumentNode) => n.kind === 'CONCESSION' || n.kind === 'SUPPORT';
  const isSuperseded = (id: string) => refinedBy.has(id);

  const activeEvalNodes = paperNodes.filter((n) => !isAnnotation(n) && !isSuperseded(n.arg_id));
  const activeIds = new Set(activeEvalNodes.map((n) => n.arg_id));

  // Build attack adjacency (incoming & outgoing) and resolved dependency lists
  const attackersMap = new Map<string, string[]>();
  const attackOutMap = new Map<string, string[]>();
  const premisesMap = new Map<string, string[]>();

  for (const n of activeEvalNodes) {
    attackersMap.set(n.arg_id, []);
    attackOutMap.set(n.arg_id, []);
    premisesMap.set(n.arg_id, []);
  }

  for (const e of paperEdges) {
    if (e.edge_type === 'ATTACKS') {
      if (activeIds.has(e.from_arg_id) && activeIds.has(e.to_arg_id) && e.from_arg_id !== e.to_arg_id) {
        attackersMap.get(e.to_arg_id)!.push(e.from_arg_id);
        attackOutMap.get(e.from_arg_id)!.push(e.to_arg_id);
      }
    } else if (e.edge_type === 'DEPENDS_ON') {
      if (activeIds.has(e.from_arg_id) && nodeMap.has(e.to_arg_id)) {
        // Resolve dependency through any refinement chain (narrowing C1 -> C1' can rescue C3!)
        const resolvedPremise = followRefinementChain(e.to_arg_id, refinedBy);
        if (resolvedPremise !== e.from_arg_id && activeIds.has(resolvedPremise)) {
          const list = premisesMap.get(e.from_arg_id)!;
          if (!list.includes(resolvedPremise)) {
            list.push(resolvedPremise);
          }
        }
      }
    }
  }

  // Fixed-point Caminada grounded labeling
  const labelMap = new Map<string, DungLabel>();
  const roundMap = new Map<string, number>();
  const reasonMap = new Map<string, string>();
  const depDefeatMap = new Map<string, boolean>();
  const steps: SolverStep[] = [];

  let round = 0;
  let changed = true;

  while (changed && round <= activeEvalNodes.length + 2) {
    changed = false;
    round += 1;
    const roundChanges: SolverStepChange[] = [];

    // Pass 1: Determine nodes that become OUT (attacked by IN, or premise is OUT)
    for (const n of activeEvalNodes) {
      if (labelMap.has(n.arg_id)) continue;

      const attackers = attackersMap.get(n.arg_id) || [];
      const inAttackerId = attackers.find((attId) => labelMap.get(attId) === 'IN');
      if (inAttackerId) {
        const attacker = nodeMap.get(inAttackerId)!;
        const cat = attacker.category ? ` (${attacker.category.replace(/_/g, ' ')})` : '';
        const reason = `Defeated by ${attacker.code}${cat}`;
        roundChanges.push({
          arg_id: n.arg_id,
          code: n.code,
          label: 'OUT',
          reason,
          defeated_by_dependency: false,
        });
        continue;
      }

      const premises = premisesMap.get(n.arg_id) || [];
      const outPremiseId = premises.find((pId) => labelMap.get(pId) === 'OUT');
      if (outPremiseId) {
        const premise = nodeMap.get(outPremiseId)!;
        const reason = `Domino collapse: prerequisite ${premise.code} defeated`;
        roundChanges.push({
          arg_id: n.arg_id,
          code: n.code,
          label: 'OUT',
          reason,
          defeated_by_dependency: true,
        });
      }
    }

    // Pass 2: Determine nodes that become IN (all attackers OUT and all premises IN)
    for (const n of activeEvalNodes) {
      if (labelMap.has(n.arg_id)) continue;
      if (roundChanges.some((c) => c.arg_id === n.arg_id)) continue;

      const attackers = attackersMap.get(n.arg_id) || [];
      const premises = premisesMap.get(n.arg_id) || [];

      const allAttackersOut = attackers.every((attId) => labelMap.get(attId) === 'OUT');
      const allPremisesIn = premises.every((pId) => labelMap.get(pId) === 'IN');

      if (allAttackersOut && allPremisesIn) {
        let reason = 'Unattacked — stands by default';
        if (attackers.length > 0) {
          const attCodes = attackers.map((id) => codeMap.get(id)).join(', ');
          reason = `Defended — all attacker(s) defeated (${attCodes})`;
        } else if (premises.length > 0) {
          const pCodes = premises.map((id) => codeMap.get(id)).join(', ');
          reason = `Supported — all prerequisite(s) survived (${pCodes})`;
        }
        roundChanges.push({
          arg_id: n.arg_id,
          code: n.code,
          label: 'IN',
          reason,
          defeated_by_dependency: false,
        });
      }
    }

    if (roundChanges.length > 0) {
      changed = true;
      for (const ch of roundChanges) {
        labelMap.set(ch.arg_id, ch.label);
        roundMap.set(ch.arg_id, round);
        reasonMap.set(ch.arg_id, ch.reason);
        depDefeatMap.set(ch.arg_id, ch.defeated_by_dependency);
      }

      const inCount = roundChanges.filter((c) => c.label === 'IN').length;
      const outCount = roundChanges.filter((c) => c.label === 'OUT').length;
      const parts: string[] = [];
      if (inCount > 0) parts.push(`${inCount} IN`);
      if (outCount > 0) parts.push(`${outCount} OUT`);

      steps.push({
        round,
        summary: `Round ${round}: ${parts.join(', ')}`,
        changes: roundChanges,
      });
    }
  }

  // Remaining unlabeled nodes are UNDECIDED (mutual attack cycle or blocked downstream)
  const undecidedIds = new Set<string>();
  const undecidedChanges: SolverStepChange[] = [];
  for (const n of activeEvalNodes) {
    if (!labelMap.has(n.arg_id)) {
      undecidedIds.add(n.arg_id);
      labelMap.set(n.arg_id, 'UNDECIDED');
      roundMap.set(n.arg_id, steps.length + 1);
      const reason = 'Unresolved attack cycle — requires Chair adjudication';
      reasonMap.set(n.arg_id, reason);
      depDefeatMap.set(n.arg_id, false);
      undecidedChanges.push({
        arg_id: n.arg_id,
        code: n.code,
        label: 'UNDECIDED',
        reason,
        defeated_by_dependency: false,
      });
    }
  }

  const { cycleIds, cycleCodes } = findAttackCycles(undecidedIds, attackOutMap, codeMap);

  // Refine reason text for direct cycle members vs nodes downstream of cycles
  if (undecidedChanges.length > 0) {
    const inDirectCycle = new Set(cycleIds.flat());
    for (const ch of undecidedChanges) {
      if (inDirectCycle.has(ch.arg_id)) {
        const matchingCycle = cycleCodes.find((_, i) => cycleIds[i].includes(ch.arg_id));
        const msg = matchingCycle
          ? `Deadlock in cycle (${matchingCycle.join(' ↔ ')}) — Chair ruling needed`
          : 'Unresolved mutual attack cycle — Chair ruling needed';
        ch.reason = msg;
        reasonMap.set(ch.arg_id, msg);
      } else {
        const msg = 'Blocked by upstream UNDECIDED cycle';
        ch.reason = msg;
        reasonMap.set(ch.arg_id, msg);
      }
    }
    steps.push({
      round: steps.length + 1,
      summary: `Fixpoint: ${undecidedChanges.length} UNDECIDED`,
      changes: undecidedChanges,
    });
  }

  // Construct final labeled node array (including superseded & annotation nodes)
  const labeledNodes: LabeledArgument[] = paperNodes.map((n) => {
    const supById = refinedBy.get(n.arg_id) || null;
    const supByCode = supById ? codeMap.get(supById) || null : null;

    if (supById) {
      return {
        ...n,
        label: 'SUPERSEDED',
        round: 0,
        reason: `Narrowed & replaced by ${supByCode}`,
        defeated_by_dependency: false,
        superseded_by_id: supById,
        superseded_by_code: supByCode,
        attackers: paperEdges
          .filter((e) => e.edge_type === 'ATTACKS' && e.to_arg_id === n.arg_id)
          .map((e) => e.from_arg_id),
        resolved_premises: [],
      };
    }

    if (isAnnotation(n)) {
      return {
        ...n,
        label: 'IN',
        round: 0,
        reason: n.kind === 'CONCESSION' ? 'Author concession logged' : 'Empirical support note',
        defeated_by_dependency: false,
        superseded_by_id: null,
        superseded_by_code: null,
        attackers: [],
        resolved_premises: [],
      };
    }

    return {
      ...n,
      label: labelMap.get(n.arg_id) || 'UNDECIDED',
      round: roundMap.get(n.arg_id) || 0,
      reason: reasonMap.get(n.arg_id) || '',
      defeated_by_dependency: depDefeatMap.get(n.arg_id) || false,
      superseded_by_id: null,
      superseded_by_code: null,
      attackers: attackersMap.get(n.arg_id) || [],
      resolved_premises: premisesMap.get(n.arg_id) || [],
    };
  });

  // Compute verdict from active claim nodes (CLAIM or NARROWING that are not SUPERSEDED)
  const activeClaims = labeledNodes.filter(
    (n) => (n.kind === 'CLAIM' || n.kind === 'NARROWING') && n.label !== 'SUPERSEDED'
  );
  const coreClaims = activeClaims.filter((n) => n.is_core);
  const narrowedCount = labeledNodes.filter((n) => n.label === 'SUPERSEDED').length;
  const attackCount = labeledNodes.filter((n) => n.kind === 'ATTACK').length;

  const coreIn = coreClaims.filter((n) => n.label === 'IN').length;
  const coreOut = coreClaims.filter((n) => n.label === 'OUT').length;
  const coreUndecided = coreClaims.filter((n) => n.label === 'UNDECIDED').length;
  const totalClaimsIn = activeClaims.filter((n) => n.label === 'IN').length;
  const totalClaimsOut = activeClaims.filter((n) => n.label === 'OUT').length;
  const totalClaimsUndecided = activeClaims.filter((n) => n.label === 'UNDECIDED').length;

  let verdict: TrialVerdict = 'ACCEPTED';
  if (totalClaimsUndecided > 0 || cycleIds.length > 0) {
    verdict = 'NEEDS_ADJUDICATION';
  } else if (coreClaims.length > 0 && coreIn === 0) {
    verdict = 'REJECTED';
  } else if (coreClaims.length === 0 && activeClaims.length > 0 && totalClaimsIn === 0) {
    verdict = 'REJECTED';
  } else if (totalClaimsOut > 0 || narrowedCount > 0) {
    verdict = 'ACCEPTED_QUALIFIED';
  } else {
    verdict = 'ACCEPTED';
  }

  const summary: VerdictSummary = {
    verdict,
    core_in: coreIn,
    core_out: coreOut,
    core_undecided: coreUndecided,
    total_claims_in: totalClaimsIn,
    total_claims_out: totalClaimsOut,
    total_claims_undecided: totalClaimsUndecided,
    narrowed_count: narrowedCount,
    attack_count: attackCount,
    cycle_count: cycleIds.length,
  };

  return {
    paper_id: paperId,
    nodes: labeledNodes,
    edges: paperEdges,
    steps,
    cycles: cycleCodes,
    cycle_arg_ids: cycleIds,
    summary,
    verdict,
    rounds: steps.length,
  };
}

/**
 * Computes a deterministic SHA-256 cryptographic digest of a paper's Claim-Trial verdict.
 * Anchored inside the publication hash-chain so nobody can retroactively alter which
 * claims survived or were defeated after publication.
 */
export async function computeVerdictDigest(trial: PaperTrialResult): Promise<string> {
  const canonicalPayload = JSON.stringify({
    paper_id: trial.paper_id,
    verdict: trial.verdict,
    summary: trial.summary,
    claims: trial.nodes
      .filter((n) => n.kind === 'CLAIM' || n.kind === 'NARROWING')
      .sort((a, b) => a.arg_id.localeCompare(b.arg_id))
      .map((n) => ({
        id: n.arg_id,
        code: n.code,
        kind: n.kind,
        is_core: n.is_core,
        label: n.label,
        body: n.body,
      })),
  });
  return computeSHA256(canonicalPayload);
}

/**
 * Formats verdict badges cleanly across UI pages.
 */
export function getVerdictMeta(verdict: TrialVerdict): {
  label: string;
  shortLabel: string;
  className: string;
  description: string;
} {
  switch (verdict) {
    case 'ACCEPTED':
      return {
        label: 'Full Accept (All Claims Undefeated)',
        shortLabel: 'Full Accept',
        className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        description: 'Every core and supporting claim survived formal attack undefeated.',
      };
    case 'ACCEPTED_QUALIFIED':
      return {
        label: 'Qualified Accept (Scoped Truth Graph)',
        shortLabel: 'Qualified Accept',
        className: 'bg-sky-50 text-sky-700 border border-sky-200',
        description: 'Core thesis survived, with narrowed scope or defeated peripheral claims.',
      };
    case 'NEEDS_ADJUDICATION':
      return {
        label: 'Needs Adjudication (Cycle Deadlock)',
        shortLabel: 'Cycle Deadlock',
        className: 'bg-amber-50 text-amber-800 border border-amber-200',
        description: 'An unresolved mutual-attack cycle left arguments UNDECIDED.',
      };
    case 'REJECTED':
      return {
        label: 'Rejected (Core Claims Defeated)',
        shortLabel: 'Rejected',
        className: 'bg-rose-50 text-rose-700 border border-rose-200',
        description: 'All core claims were defeated under grounded semantics.',
      };
  }
}

export const ATTACK_CATEGORY_LABELS: Record<string, string> = {
  COUNTER_EXAMPLE: 'Counter-Example',
  MISSING_ASSUMPTION: 'Missing Assumption',
  MATH_FLAW: 'Math / Proof Flaw',
  STALE_BASELINE: 'Stale Baseline',
  METHOD_GAP: 'Method Gap',
  SCOPE_OVERREACH: 'Scope Overreach',
};

'use client';

import { useState, useEffect, createContext, useContext, ReactNode, useMemo } from 'react';
import {
  User,
  Track,
  Paper,
  ReviewAssignment,
  ArgumentNode,
  ArgumentEdge,
  BlindArgumentNode,
  PaperTrialResult,
  AttackCategory,
  Publication,
  BlindReviewerPaper,
  TrackAnalytics,
  ChainVerificationReport,
  UserRole,
} from '@/types/database';
import {
  INITIAL_USERS,
  INITIAL_TRACKS,
  INITIAL_PAPERS,
  INITIAL_ASSIGNMENTS,
  INITIAL_ARGUMENTS,
  INITIAL_ARGUMENT_EDGES,
  INITIAL_PUBLICATIONS,
} from './seed-data';
import { computeSHA256, calculateTrigramSimilarity, normalizeTitle } from './crypto';
import { solveGroundedSemantics, computeVerdictDigest } from './dung';

interface ToastMessage {
  id: string;
  type: 'error' | 'warning' | 'success' | 'info';
  title: string;
  description: string;
  code?: string;
}

export interface NewClaimInput {
  body: string;
  is_core: boolean;
  depends_on_index?: number | null;
}

interface AcademicContextType {
  currentUser: User;
  users: User[];
  setCurrentUser: (user: User) => void;
  setRole: (role: UserRole) => void;

  tracks: Track[];
  papers: Paper[];
  assignments: ReviewAssignment[];
  argumentNodes: ArgumentNode[];
  argumentEdges: ArgumentEdge[];
  publications: Publication[];

  // Views / derived state
  getBlindReviewerPapers: () => BlindReviewerPaper[];
  getBlindArgumentsForPaper: (paperId: string) => BlindArgumentNode[];
  getPaperTrialResult: (paperId: string) => PaperTrialResult;
  getTrackAnalytics: () => TrackAnalytics[];

  // Core operations
  submitPaper: (data: {
    title: string;
    abstract: string;
    track_id: string;
    pdf_url?: string;
    file_hash: string;
    file_name?: string;
    claims?: NewClaimInput[];
  }) => Promise<{ paper: Paper; similarityWarning?: string }>;

  assignReviewer: (data: { paper_id: string; reviewer_id: string }) => Promise<ReviewAssignment>;

  // Formal Claim-Trial operations (Dung's Argumentation)
  addClaim: (data: {
    paper_id: string;
    body: string;
    is_core: boolean;
    depends_on_id?: string | null;
  }) => Promise<ArgumentNode>;

  fileAttack: (data: {
    paper_id: string;
    target_arg_id: string;
    category: AttackCategory;
    body: string;
  }) => Promise<ArgumentNode>;

  fileRebuttal: (data: {
    paper_id: string;
    target_arg_id: string;
    body: string;
  }) => Promise<ArgumentNode>;

  narrowClaim: (data: {
    paper_id: string;
    original_claim_id: string;
    narrowed_body: string;
  }) => Promise<ArgumentNode>;

  concedeClaim: (data: {
    paper_id: string;
    target_arg_id: string;
    note: string;
  }) => Promise<ArgumentNode>;

  addSupportNote: (data: {
    paper_id: string;
    target_arg_id: string;
    body: string;
  }) => Promise<ArgumentNode>;

  adjudicateCycle: (data: {
    paper_id: string;
    winning_arg_id: string;
    losing_arg_id: string;
    rationale: string;
  }) => Promise<ArgumentNode>;

  publishPaper: (data: { paper_id: string; doi_string?: string }) => Promise<Publication>;

  verifyChain: () => Promise<ChainVerificationReport>;
  simulateTamperChain: (mode?: 'hash' | 'verdict') => Promise<void>;
  resetToSeedData: () => void;

  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;
}

const AcademicContext = createContext<AcademicContextType | null>(null);

const STORAGE_KEY = 'academic_system_db_v2_claim_trial';

function nextCode(nodes: ArgumentNode[], paperId: string, prefix: string): string {
  const existing = nodes.filter((n) => n.paper_id === paperId && n.code.startsWith(prefix) && !n.code.includes("'"));
  return `${prefix}${existing.length + 1}`;
}

function makeId(prefix: string): string {
  return `${prefix}00000-${Math.random().toString(36).substring(2, 6)}-0000-0000-${Date.now().toString(16).slice(-12)}`;
}

export function AcademicProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [currentUser, setCurrentUser] = useState<User>(INITIAL_USERS[4]); // Elena Vasquez (Chair)
  const [tracks, setTracks] = useState<Track[]>(INITIAL_TRACKS);
  const [papers, setPapers] = useState<Paper[]>(INITIAL_PAPERS);
  const [assignments, setAssignments] = useState<ReviewAssignment[]>(INITIAL_ASSIGNMENTS);
  const [argumentNodes, setArgumentNodes] = useState<ArgumentNode[]>(INITIAL_ARGUMENTS);
  const [argumentEdges, setArgumentEdges] = useState<ArgumentEdge[]>(INITIAL_ARGUMENT_EDGES);
  const [publications, setPublications] = useState<Publication[]>(INITIAL_PUBLICATIONS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.papers && parsed.argumentNodes && parsed.argumentEdges) {
          setUsers(parsed.users || INITIAL_USERS);
          setTracks(parsed.tracks || INITIAL_TRACKS);
          setPapers(parsed.papers);
          setAssignments(parsed.assignments || INITIAL_ASSIGNMENTS);
          setArgumentNodes(parsed.argumentNodes);
          setArgumentEdges(parsed.argumentEdges);
          setPublications(parsed.publications || INITIAL_PUBLICATIONS);
          if (parsed.currentUserId) {
            const found = (parsed.users || INITIAL_USERS).find(
              (u: User) => u.user_id === parsed.currentUserId
            );
            if (found) setCurrentUser(found);
          }
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);

  const saveState = (
    newPapers = papers,
    newAssignments = assignments,
    newNodes = argumentNodes,
    newEdges = argumentEdges,
    newPublications = publications,
    newUsers = users,
    activeUser = currentUser
  ) => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          users: newUsers,
          tracks,
          papers: newPapers,
          assignments: newAssignments,
          argumentNodes: newNodes,
          argumentEdges: newEdges,
          publications: newPublications,
          currentUserId: activeUser.user_id,
        })
      );
    } catch {
      // ignore quota errors
    }
  };

  const addToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const setRole = (role: UserRole) => {
    const candidate = users.find((u) => u.role === role);
    if (candidate) {
      setCurrentUser(candidate);
      saveState(papers, assignments, argumentNodes, argumentEdges, publications, users, candidate);
      addToast({
        type: 'info',
        title: `Switched Role to ${role}`,
        description: `Active as ${candidate.first_name} ${candidate.last_name} (${candidate.affiliation})`,
      });
    }
  };

  const resetToSeedData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setUsers(INITIAL_USERS);
    setTracks(INITIAL_TRACKS);
    setPapers(INITIAL_PAPERS);
    setAssignments(INITIAL_ASSIGNMENTS);
    setArgumentNodes(INITIAL_ARGUMENTS);
    setArgumentEdges(INITIAL_ARGUMENT_EDGES);
    setPublications(INITIAL_PUBLICATIONS);
    setCurrentUser(INITIAL_USERS[4]);
    addToast({
      type: 'success',
      title: 'Database Reset',
      description: 'Restored all tables, Claim-Trial graphs, and hash chain to canonical seed data.',
    });
  };

  // ─── Blind View Helper: blind_paper_arguments ─────────────────────────────
  const getBlindArgumentsForPaper = (
    paperId: string,
    overrideNodes = argumentNodes,
    overridePapers = papers
  ): BlindArgumentNode[] => {
    const paper = overridePapers.find((p) => p.paper_id === paperId);
    if (!paper) return [];

    const isPublished = paper.status === 'PUBLISHED';
    const paperAssignments = assignments
      .filter((a) => a.paper_id === paperId)
      .sort((a, b) => new Date(a.assigned_at).getTime() - new Date(b.assigned_at).getTime());

    const reviewerNumberMap = new Map<string, number>();
    paperAssignments.forEach((a, idx) => {
      reviewerNumberMap.set(a.reviewer_id, idx + 1);
    });

    return overrideNodes
      .filter((n) => n.paper_id === paperId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map((n) => {
        const user = users.find((u) => u.user_id === n.author_user_id);
        const role: UserRole = user?.role || 'AUTHOR';

        let displayName = 'Anonymous';
        if (!isPublished) {
          if (role === 'AUTHOR') displayName = 'Author (Blind)';
          else if (role === 'REVIEWER') displayName = `Reviewer #${reviewerNumberMap.get(n.author_user_id) || 1}`;
          else displayName = 'Track Chair';
        } else if (user) {
          displayName = `${user.first_name} ${user.last_name}`;
        }

        return {
          arg_id: n.arg_id,
          paper_id: n.paper_id,
          author_user_id: isPublished ? n.author_user_id : null,
          author_role: role,
          display_name: displayName,
          kind: n.kind,
          category: n.category,
          code: n.code,
          body: n.body,
          is_core: n.is_core,
          narrowed_from_id: n.narrowed_from_id,
          created_at: n.created_at,
          double_blind_active: !isPublished,
        };
      });
  };

  // ─── Grounded Semantics Solver Selector ───────────────────────────────────
  const getPaperTrialResult = (
    paperId: string,
    overrideNodes = argumentNodes,
    overrideEdges = argumentEdges,
    overridePapers = papers
  ): PaperTrialResult => {
    const blindArgs = getBlindArgumentsForPaper(paperId, overrideNodes, overridePapers);
    return solveGroundedSemantics(paperId, blindArgs, overrideEdges);
  };

  // ─── Trigger 3A & Deduplication: submitPaper (+ initial atomic claims) ────
  const submitPaper = async (data: {
    title: string;
    abstract: string;
    track_id: string;
    pdf_url?: string;
    file_hash: string;
    file_name?: string;
    claims?: NewClaimInput[];
  }) => {
    const normTitle = normalizeTitle(data.title);

    const existingHash = papers.find((p) => p.file_hash?.toLowerCase() === data.file_hash.toLowerCase());
    if (existingHash) {
      const err = new Error(
        `UNIQUE_VIOLATION: duplicate key value violates unique constraint "papers_file_hash_key". Matches existing paper: "${existingHash.title}".`
      );
      addToast({
        type: 'error',
        title: 'PostgreSQL Constraint: UNIQUE(file_hash)',
        description: `Duplicate SHA-256 detected: ${data.file_hash.slice(0, 16)}... Matches "${existingHash.title}".`,
        code: '23505 (unique_violation)',
      });
      throw err;
    }

    const existingTitleTrack = papers.find(
      (p) => p.author_id === currentUser.user_id && p.track_id === data.track_id && p.normalized_title === normTitle
    );
    if (existingTitleTrack) {
      const err = new Error('UNIQUE_VIOLATION: Author has already submitted this manuscript title to this track.');
      addToast({
        type: 'error',
        title: 'PostgreSQL Constraint: uq_author_track_title',
        description: 'You have already submitted an identical title in this track.',
        code: '23505 (unique_violation)',
      });
      throw err;
    }

    let similarityWarning: string | undefined;
    for (const p of papers) {
      const sim = calculateTrigramSimilarity(p.normalized_title, normTitle);
      if (sim > 0.6) {
        similarityWarning = `TITLE_SIMILARITY_ALERT: New paper title is ${Math.round(
          sim * 100
        )}% similar to "${p.title}" (ID: ${p.paper_id.slice(0, 8)}).`;
        addToast({
          type: 'warning',
          title: 'PostgreSQL Trigger: trg_title_similarity',
          description: similarityWarning,
          code: 'TRIGGER_WARNING_01',
        });
        break;
      }
    }

    const paperId = makeId('e00');
    const now = Date.now();
    const newPaper: Paper = {
      paper_id: paperId,
      author_id: currentUser.user_id,
      track_id: data.track_id,
      title: data.title.trim(),
      normalized_title: normTitle,
      abstract: data.abstract.trim(),
      pdf_url: data.pdf_url || `/papers/${data.file_name || 'manuscript.pdf'}`,
      file_hash: data.file_hash,
      status: 'SUBMITTED',
      submitted_at: new Date(now).toISOString(),
    };

    const claimInputs = (data.claims || []).filter((c) => c.body.trim().length > 0);
    const createdClaims: ArgumentNode[] = [];
    const createdEdges: ArgumentEdge[] = [];

    claimInputs.forEach((c, idx) => {
      const arg: ArgumentNode = {
        arg_id: makeId(`11${idx}`),
        paper_id: paperId,
        author_user_id: currentUser.user_id,
        kind: 'CLAIM',
        category: null,
        code: `C${idx + 1}`,
        body: c.body.trim(),
        is_core: c.is_core,
        narrowed_from_id: null,
        created_at: new Date(now + (idx + 1) * 100).toISOString(),
      };
      createdClaims.push(arg);

      if (
        typeof c.depends_on_index === 'number' &&
        c.depends_on_index >= 0 &&
        c.depends_on_index < createdClaims.length &&
        c.depends_on_index !== idx
      ) {
        createdEdges.push({
          edge_id: makeId(`22${idx}`),
          paper_id: paperId,
          from_arg_id: arg.arg_id,
          to_arg_id: createdClaims[c.depends_on_index].arg_id,
          edge_type: 'DEPENDS_ON',
          created_at: new Date(now + (idx + 1) * 100 + 20).toISOString(),
        });
      }
    });

    const updatedPapers = [newPaper, ...papers];
    const updatedNodes = [...argumentNodes, ...createdClaims];
    const updatedEdges = [...argumentEdges, ...createdEdges];

    setPapers(updatedPapers);
    setArgumentNodes(updatedNodes);
    setArgumentEdges(updatedEdges);
    saveState(updatedPapers, assignments, updatedNodes, updatedEdges, publications, users, currentUser);

    addToast({
      type: 'success',
      title: 'Manuscript & Claim Graph Submitted',
      description: `"${data.title.slice(0, 32)}..." anchored with ${createdClaims.length} falsifiable claim(s) and SHA-256 ${data.file_hash.slice(0, 10)}...`,
    });

    return { paper: newPaper, similarityWarning };
  };

  // ─── Trigger 3C: Conflict of Interest (COI) Guard ─────────────────────────
  const assignReviewer = async ({ paper_id, reviewer_id }: { paper_id: string; reviewer_id: string }) => {
    const targetPaper = papers.find((p) => p.paper_id === paper_id);
    if (!targetPaper) throw new Error('Paper not found');

    const author = users.find((u) => u.user_id === targetPaper.author_id);
    const reviewer = users.find((u) => u.user_id === reviewer_id);
    if (!reviewer || !author) throw new Error('User details missing');

    const alreadyAssigned = assignments.find((a) => a.paper_id === paper_id && a.reviewer_id === reviewer_id);
    if (alreadyAssigned) {
      const err = new Error('This reviewer is already assigned to this paper.');
      addToast({
        type: 'error',
        title: 'PostgreSQL Constraint: uq_paper_reviewer',
        description: `${reviewer.first_name} ${reviewer.last_name} is already assigned to this paper.`,
        code: '23505 (unique_violation)',
      });
      throw err;
    }

    if (reviewer_id === targetPaper.author_id) {
      const msg = `COI_SELF_REVIEW: Reviewer "${reviewer.first_name} ${reviewer.last_name}" cannot review their own paper "${targetPaper.title}".`;
      addToast({
        type: 'error',
        title: 'PostgreSQL Trigger: COI_SELF_REVIEW',
        description: msg,
        code: 'integrity_constraint_violation',
      });
      throw new Error(msg);
    }

    if (reviewer.affiliation.trim().toLowerCase() === author.affiliation.trim().toLowerCase()) {
      const msg = `COI_INSTITUTIONAL: Reviewer "${reviewer.first_name} ${reviewer.last_name}" shares affiliation "${reviewer.affiliation}" with author "${author.first_name} ${author.last_name}".`;
      addToast({
        type: 'error',
        title: 'PostgreSQL Trigger: COI_INSTITUTIONAL',
        description: msg,
        code: 'integrity_constraint_violation',
      });
      throw new Error(msg);
    }

    const hasRing = papers.some((p2) => {
      if (p2.author_id !== reviewer_id) return false;
      if (p2.track_id !== targetPaper.track_id) return false;
      return assignments.some(
        (ra2) => ra2.paper_id === p2.paper_id && ra2.reviewer_id === author.user_id && ra2.status === 'ASSIGNED'
      );
    });

    if (hasRing) {
      const track = tracks.find((t) => t.track_id === targetPaper.track_id);
      const msg = `COI_REVIEW_RING: Tit-for-tat detected in track "${track?.track_name}". Cross-assignment blocked.`;
      addToast({
        type: 'error',
        title: 'PostgreSQL Trigger: COI_REVIEW_RING',
        description: msg,
        code: 'integrity_constraint_violation',
      });
      throw new Error(msg);
    }

    const newAssignment: ReviewAssignment = {
      assignment_id: makeId('f00'),
      paper_id,
      reviewer_id,
      assigned_at: new Date().toISOString(),
      status: 'ASSIGNED',
    };

    let updatedPapers = papers;
    if (targetPaper.status === 'SUBMITTED') {
      updatedPapers = papers.map((p) => (p.paper_id === paper_id ? { ...p, status: 'UNDER_REVIEW' } : p));
      setPapers(updatedPapers);
    }

    const updatedAssignments = [...assignments, newAssignment];
    setAssignments(updatedAssignments);
    saveState(updatedPapers, updatedAssignments, argumentNodes, argumentEdges, publications, users, currentUser);

    addToast({
      type: 'success',
      title: 'Reviewer Assigned',
      description: `Assigned ${reviewer.first_name} ${reviewer.last_name} (all 3 COI trigger checks passed).`,
    });

    return newAssignment;
  };

  // ─── Claim-Trial Actions ──────────────────────────────────────────────────

  const addClaim = async ({
    paper_id,
    body,
    is_core,
    depends_on_id,
  }: {
    paper_id: string;
    body: string;
    is_core: boolean;
    depends_on_id?: string | null;
  }) => {
    const paper = papers.find((p) => p.paper_id === paper_id);
    if (!paper) throw new Error('Paper not found');

    const code = nextCode(argumentNodes, paper_id, 'C');
    const now = new Date().toISOString();
    const newNode: ArgumentNode = {
      arg_id: makeId('110'),
      paper_id,
      author_user_id: currentUser.user_id,
      kind: 'CLAIM',
      category: null,
      code,
      body: body.trim(),
      is_core,
      narrowed_from_id: null,
      created_at: now,
    };

    const updatedNodes = [...argumentNodes, newNode];
    const updatedEdges = depends_on_id
      ? [
          ...argumentEdges,
          {
            edge_id: makeId('220'),
            paper_id,
            from_arg_id: newNode.arg_id,
            to_arg_id: depends_on_id,
            edge_type: 'DEPENDS_ON' as const,
            created_at: now,
          },
        ]
      : argumentEdges;

    setArgumentNodes(updatedNodes);
    setArgumentEdges(updatedEdges);
    saveState(papers, assignments, updatedNodes, updatedEdges, publications, users, currentUser);

    addToast({
      type: 'success',
      title: `Claim ${code} Added`,
      description: `${is_core ? 'Core' : 'Supporting'} falsifiable claim registered in the trial graph.`,
    });
    return newNode;
  };

  const fileAttack = async ({
    paper_id,
    target_arg_id,
    category,
    body,
  }: {
    paper_id: string;
    target_arg_id: string;
    category: AttackCategory;
    body: string;
  }) => {
    const target = argumentNodes.find((n) => n.arg_id === target_arg_id && n.paper_id === paper_id);
    if (!target) throw new Error('Target argument not found in this paper');

    const code = nextCode(argumentNodes, paper_id, 'A');
    const now = new Date().toISOString();
    const attackNode: ArgumentNode = {
      arg_id: makeId('11a'),
      paper_id,
      author_user_id: currentUser.user_id,
      kind: 'ATTACK',
      category,
      code,
      body: body.trim(),
      is_core: false,
      narrowed_from_id: null,
      created_at: now,
    };
    const attackEdge: ArgumentEdge = {
      edge_id: makeId('22a'),
      paper_id,
      from_arg_id: attackNode.arg_id,
      to_arg_id: target_arg_id,
      edge_type: 'ATTACKS',
      created_at: now,
    };

    const updatedNodes = [...argumentNodes, attackNode];
    const updatedEdges = [...argumentEdges, attackEdge];
    const updatedAssignments = assignments.map((a) =>
      a.paper_id === paper_id && a.reviewer_id === currentUser.user_id
        ? { ...a, status: 'COMPLETED' as const }
        : a
    );
    const updatedPapers = papers.map((p) =>
      p.paper_id === paper_id && p.status === 'UNDER_REVIEW' ? { ...p, status: 'REBUTTAL' as const } : p
    );

    const nextTrial = getPaperTrialResult(paper_id, updatedNodes, updatedEdges, updatedPapers);

    setArgumentNodes(updatedNodes);
    setArgumentEdges(updatedEdges);
    setAssignments(updatedAssignments);
    setPapers(updatedPapers);
    saveState(updatedPapers, updatedAssignments, updatedNodes, updatedEdges, publications, users, currentUser);

    addToast({
      type: nextTrial.summary.core_out > 0 ? 'warning' : 'success',
      title: `Attack ${code} Filed Against ${target.code}`,
      description: `Solver re-computed in ${nextTrial.rounds} round(s): ${nextTrial.summary.total_claims_in} IN / ${nextTrial.summary.total_claims_out} OUT / ${nextTrial.summary.cycle_count} Cycle(s).`,
      code: nextTrial.verdict,
    });
    return attackNode;
  };

  const fileRebuttal = async ({
    paper_id,
    target_arg_id,
    body,
  }: {
    paper_id: string;
    target_arg_id: string;
    body: string;
  }) => {
    const target = argumentNodes.find((n) => n.arg_id === target_arg_id && n.paper_id === paper_id);
    if (!target) throw new Error('Target attack not found');

    const code = nextCode(argumentNodes, paper_id, 'R');
    const now = new Date().toISOString();
    const rebuttalNode: ArgumentNode = {
      arg_id: makeId('11b'),
      paper_id,
      author_user_id: currentUser.user_id,
      kind: 'REBUTTAL',
      category: null,
      code,
      body: body.trim(),
      is_core: false,
      narrowed_from_id: null,
      created_at: now,
    };
    const rebuttalEdge: ArgumentEdge = {
      edge_id: makeId('22b'),
      paper_id,
      from_arg_id: rebuttalNode.arg_id,
      to_arg_id: target_arg_id,
      edge_type: 'ATTACKS',
      created_at: now,
    };

    const updatedNodes = [...argumentNodes, rebuttalNode];
    const updatedEdges = [...argumentEdges, rebuttalEdge];
    const nextTrial = getPaperTrialResult(paper_id, updatedNodes, updatedEdges, papers);

    setArgumentNodes(updatedNodes);
    setArgumentEdges(updatedEdges);
    saveState(papers, assignments, updatedNodes, updatedEdges, publications, users, currentUser);

    addToast({
      type: 'success',
      title: `Rebuttal ${code} Defended ${target.code}`,
      description: `Grounded semantics updated → Verdict: ${nextTrial.verdict.replace(/_/g, ' ')} (${nextTrial.summary.total_claims_in} IN / ${nextTrial.summary.total_claims_out} OUT).`,
    });
    return rebuttalNode;
  };

  const narrowClaim = async ({
    paper_id,
    original_claim_id,
    narrowed_body,
  }: {
    paper_id: string;
    original_claim_id: string;
    narrowed_body: string;
  }) => {
    const orig = argumentNodes.find((n) => n.arg_id === original_claim_id && n.paper_id === paper_id);
    if (!orig) throw new Error('Original claim not found');

    const narrowedCode = `${orig.code}'`;
    const now = new Date().toISOString();
    const narrowedNode: ArgumentNode = {
      arg_id: makeId('11c'),
      paper_id,
      author_user_id: currentUser.user_id,
      kind: 'NARROWING',
      category: null,
      code: narrowedCode,
      body: narrowed_body.trim(),
      is_core: orig.is_core,
      narrowed_from_id: orig.arg_id,
      created_at: now,
    };
    const refineEdge: ArgumentEdge = {
      edge_id: makeId('22c'),
      paper_id,
      from_arg_id: narrowedNode.arg_id,
      to_arg_id: orig.arg_id,
      edge_type: 'REFINES',
      created_at: now,
    };

    const updatedNodes = [...argumentNodes, narrowedNode];
    const updatedEdges = [...argumentEdges, refineEdge];
    const nextTrial = getPaperTrialResult(paper_id, updatedNodes, updatedEdges, papers);

    setArgumentNodes(updatedNodes);
    setArgumentEdges(updatedEdges);
    saveState(papers, assignments, updatedNodes, updatedEdges, publications, users, currentUser);

    addToast({
      type: 'success',
      title: `Claim ${orig.code} Narrowed → ${narrowedCode}`,
      description: `Dependent claims re-evaluated! New verdict: ${nextTrial.verdict.replace(/_/g, ' ')} (${nextTrial.summary.total_claims_in} IN / ${nextTrial.summary.total_claims_out} OUT).`,
    });
    return narrowedNode;
  };

  const concedeClaim = async ({
    paper_id,
    target_arg_id,
    note,
  }: {
    paper_id: string;
    target_arg_id: string;
    note: string;
  }) => {
    const target = argumentNodes.find((n) => n.arg_id === target_arg_id && n.paper_id === paper_id);
    if (!target) throw new Error('Claim not found');

    const code = nextCode(argumentNodes, paper_id, 'K');
    const node: ArgumentNode = {
      arg_id: makeId('11d'),
      paper_id,
      author_user_id: currentUser.user_id,
      kind: 'CONCESSION',
      category: null,
      code,
      body: `Conceded ${target.code}: ${note.trim()}`,
      is_core: false,
      narrowed_from_id: target.arg_id,
      created_at: new Date().toISOString(),
    };

    const updatedNodes = [...argumentNodes, node];
    setArgumentNodes(updatedNodes);
    saveState(papers, assignments, updatedNodes, argumentEdges, publications, users, currentUser);

    addToast({
      type: 'info',
      title: `Concession ${code} Logged`,
      description: `Author formally conceded ${target.code}; graph status preserved honestly for qualified publication.`,
    });
    return node;
  };

  const addSupportNote = async ({
    paper_id,
    target_arg_id,
    body,
  }: {
    paper_id: string;
    target_arg_id: string;
    body: string;
  }) => {
    const target = argumentNodes.find((n) => n.arg_id === target_arg_id && n.paper_id === paper_id);
    if (!target) throw new Error('Claim not found');

    const code = nextCode(argumentNodes, paper_id, 'S');
    const node: ArgumentNode = {
      arg_id: makeId('11e'),
      paper_id,
      author_user_id: currentUser.user_id,
      kind: 'SUPPORT',
      category: null,
      code,
      body: `Supporting ${target.code}: ${body.trim()}`,
      is_core: false,
      narrowed_from_id: target.arg_id,
      created_at: new Date().toISOString(),
    };

    const updatedNodes = [...argumentNodes, node];
    setArgumentNodes(updatedNodes);
    saveState(papers, assignments, updatedNodes, argumentEdges, publications, users, currentUser);

    addToast({
      type: 'success',
      title: `Support Note ${code} Attached`,
      description: `Reinforcing evidence logged on ${target.code}.`,
    });
    return node;
  };

  const adjudicateCycle = async ({
    paper_id,
    winning_arg_id,
    losing_arg_id,
    rationale,
  }: {
    paper_id: string;
    winning_arg_id: string;
    losing_arg_id: string;
    rationale: string;
  }) => {
    if (currentUser.role !== 'CHAIR') {
      const msg = 'CHAIR_ONLY: Only a Track Chair can insert a cycle-breaking RULING node.';
      addToast({
        type: 'error',
        title: 'PostgreSQL RLS / Trigger Block',
        description: msg,
        code: 'insufficient_privilege',
      });
      throw new Error(msg);
    }

    const winner = argumentNodes.find((n) => n.arg_id === winning_arg_id);
    const loser = argumentNodes.find((n) => n.arg_id === losing_arg_id);
    if (!winner || !loser) throw new Error('Arguments missing');

    const code = nextCode(argumentNodes, paper_id, 'G');
    const now = new Date().toISOString();
    const rulingNode: ArgumentNode = {
      arg_id: makeId('11f'),
      paper_id,
      author_user_id: currentUser.user_id,
      kind: 'RULING',
      category: null,
      code,
      body: `Chair Ruling (upholds ${winner.code}, defeats ${loser.code}): ${rationale.trim()}`,
      is_core: false,
      narrowed_from_id: null,
      created_at: now,
    };
    const rulingEdge: ArgumentEdge = {
      edge_id: makeId('22f'),
      paper_id,
      from_arg_id: rulingNode.arg_id,
      to_arg_id: losing_arg_id,
      edge_type: 'ATTACKS',
      created_at: now,
    };

    const updatedNodes = [...argumentNodes, rulingNode];
    const updatedEdges = [...argumentEdges, rulingEdge];
    const nextTrial = getPaperTrialResult(paper_id, updatedNodes, updatedEdges, papers);

    setArgumentNodes(updatedNodes);
    setArgumentEdges(updatedEdges);
    saveState(papers, assignments, updatedNodes, updatedEdges, publications, users, currentUser);

    addToast({
      type: 'success',
      title: `Cycle Broken by Ruling ${code}`,
      description: `Defeated ${loser.code}; upheld ${winner.code}. Paper verdict is now ${nextTrial.verdict.replace(/_/g, ' ')}.`,
    });
    return rulingNode;
  };

  // ─── Trigger 3F: Hash-Chained Publication Ledger (+ verdict_digest!) ──────
  const publishPaper = async ({ paper_id, doi_string }: { paper_id: string; doi_string?: string }) => {
    const paper = papers.find((p) => p.paper_id === paper_id);
    if (!paper) throw new Error('Paper not found');

    if (!paper.file_hash) {
      const err = new Error(`PUBLICATION_ERROR: Paper (${paper_id}) has no file_hash.`);
      addToast({
        type: 'error',
        title: 'PostgreSQL Trigger: fn_hash_chain_publication',
        description: err.message,
        code: 'integrity_constraint_violation',
      });
      throw err;
    }

    const trial = getPaperTrialResult(paper_id);
    if (trial.verdict === 'NEEDS_ADJUDICATION') {
      const err = new Error('TRIAL_DEADLOCK: Cannot publish a paper with unresolved UNDECIDED attack cycles.');
      addToast({
        type: 'error',
        title: 'PostgreSQL Trigger: fn_hash_chain_publication',
        description: err.message,
        code: 'integrity_constraint_violation',
      });
      throw err;
    }
    if (trial.verdict === 'REJECTED') {
      const err = new Error('TRIAL_REJECTED: Cannot publish a paper whose core claims were all defeated.');
      addToast({
        type: 'error',
        title: 'PostgreSQL Trigger: fn_hash_chain_publication',
        description: err.message,
        code: 'integrity_constraint_violation',
      });
      throw err;
    }

    const verdict_digest = await computeVerdictDigest(trial);

    const sortedPubs = [...publications].sort(
      (a, b) => new Date(a.published_at).getTime() - new Date(b.published_at).getTime()
    );
    const lastPub = sortedPubs[sortedPubs.length - 1];
    const prev_block_hash = lastPub ? lastPub.record_hash : 'GENESIS';

    const doi = doi_string || `10.1145/3626789.${Math.floor(1000000 + Math.random() * 9000000)}`;
    const published_at = new Date().toISOString();

    // SHA-256(prev_block_hash || file_hash || verdict_digest || doi_string || published_at)
    const payload = `${prev_block_hash}${paper.file_hash}${verdict_digest}${doi}${published_at}`;
    const record_hash = await computeSHA256(payload);

    const newPub: Publication = {
      pub_id: makeId('cc0'),
      paper_id,
      doi_string: doi,
      published_at,
      prev_block_hash,
      verdict_digest,
      verdict_summary: trial.summary,
      record_hash,
    };

    const updatedPapers = papers.map((p) => (p.paper_id === paper_id ? { ...p, status: 'PUBLISHED' as const } : p));
    const updatedPubs = [...publications, newPub];

    setPapers(updatedPapers);
    setPublications(updatedPubs);
    saveState(updatedPapers, assignments, argumentNodes, argumentEdges, updatedPubs, users, currentUser);

    addToast({
      type: 'success',
      title: `Published (${trial.verdict === 'ACCEPTED' ? 'Full Accept' : 'Qualified Accept'})`,
      description: `DOI ${doi} chained with verdict digest ${verdict_digest.slice(0, 10)}...`,
    });

    return newPub;
  };

  // ─── RPC 5A: verify_publication_chain (checks file_hash + verdict_digest!) ─
  const verifyChain = async (): Promise<ChainVerificationReport> => {
    const sorted = [...publications].sort(
      (a, b) => new Date(a.published_at).getTime() - new Date(b.published_at).getTime()
    );

    let prevHash = 'GENESIS';
    const tampered: ChainVerificationReport['tampered'] = [];

    for (const pub of sorted) {
      const paper = papers.find((p) => p.paper_id === pub.paper_id);
      const fileHash = paper?.file_hash || '';

      if (pub.prev_block_hash !== prevHash) {
        tampered.push({
          pub_id: pub.pub_id,
          doi: pub.doi_string,
          issue: 'prev_block_hash mismatch (Broken chain linkage)',
          expected: prevHash,
          actual: pub.prev_block_hash,
        });
      }

      // Recompute verdict digest live from the actual Claim-Trial graph
      const liveTrial = getPaperTrialResult(pub.paper_id);
      const liveVerdictDigest = await computeVerdictDigest(liveTrial);
      if (pub.verdict_digest !== liveVerdictDigest) {
        tampered.push({
          pub_id: pub.pub_id,
          doi: pub.doi_string,
          issue: 'verdict_digest mismatch (Post-publication claim verdict tampered!)',
          expected: pub.verdict_digest,
          actual: liveVerdictDigest,
        });
      }

      const payload = `${pub.prev_block_hash}${fileHash}${pub.verdict_digest}${pub.doi_string}${pub.published_at}`;
      const expectedHash = await computeSHA256(payload);

      if (pub.record_hash !== expectedHash) {
        tampered.push({
          pub_id: pub.pub_id,
          doi: pub.doi_string,
          issue: 'record_hash mismatch (Block payload tampered)',
          expected: expectedHash,
          actual: pub.record_hash,
        });
      }

      prevHash = pub.record_hash;
    }

    const isValid = tampered.length === 0;
    return {
      valid: isValid,
      total: sorted.length,
      tampered_count: tampered.length,
      tampered,
      message: isValid
        ? 'Chain & Claim Verdicts Intact — 0 Tampered Records'
        : `ALERT: ${tampered.length} integrity violation(s) detected!`,
    };
  };

  const simulateTamperChain = async (mode: 'hash' | 'verdict' = 'verdict') => {
    if (publications.length === 0) return;
    if (mode === 'verdict') {
      // Maliciously rewrite a defeated/narrowed claim on Paper 1 (or Block #2) after publication!
      const pub = publications.find((p) => p.paper_id === 'e0000000-0000-0000-0000-000000000001') || publications[0];
      const targetClaim = argumentNodes.find(
        (n) => n.paper_id === pub.paper_id && (n.kind === 'CLAIM' || n.kind === 'NARROWING')
      );
      if (targetClaim) {
        const tamperedNodes = argumentNodes.map((n) =>
          n.arg_id === targetClaim.arg_id
            ? { ...n, body: `${n.body} [TAMPERED: Unverified claim secretly inflated post-publication!]` }
            : n
        );
        setArgumentNodes(tamperedNodes);
        saveState(papers, assignments, tamperedNodes, argumentEdges, publications, users, currentUser);
        addToast({
          type: 'warning',
          title: `Verdict Tampered on ${targetClaim.code}`,
          description: 'Silently altered a published claim post-hoc. Click "Verify Chain" to catch it.',
        });
        return;
      }
    }

    const tamperedPubs = publications.map((p, idx) =>
      idx === 0
        ? {
            ...p,
            record_hash: 'bad000000000000000000000000000000000000000000000000000000000bad0',
          }
        : p
    );
    setPublications(tamperedPubs);
    saveState(papers, assignments, argumentNodes, argumentEdges, tamperedPubs, users, currentUser);
    addToast({
      type: 'warning',
      title: 'Tampering Simulated on Block #1',
      description: 'Modified block hash maliciously. Click "Verify Chain" to audit.',
    });
  };

  // ─── View 4A: blind_reviewer_papers ───────────────────────────────────────
  const getBlindReviewerPapers = (): BlindReviewerPaper[] => {
    const reviewerAssignments = assignments.filter((a) => a.reviewer_id === currentUser.user_id);

    return reviewerAssignments
      .map((a) => {
        const p = papers.find((paper) => paper.paper_id === a.paper_id);
        if (!p) return null;
        const track = tracks.find((t) => t.track_id === p.track_id);
        const author = users.find((u) => u.user_id === p.author_id);
        const isPublished = p.status === 'PUBLISHED';

        return {
          paper_id: p.paper_id,
          track_id: p.track_id,
          track_name: track?.track_name || 'General',
          title: p.title,
          abstract: p.abstract,
          pdf_url: p.pdf_url,
          status: p.status,
          submitted_at: p.submitted_at,
          author_id: isPublished ? p.author_id : null,
          author_name: isPublished && author ? `${author.first_name} ${author.last_name}` : '████████',
          author_affiliation: isPublished && author ? author.affiliation : '████████',
          double_blind_active: !isPublished,
          assignment_id: a.assignment_id,
          assignment_status: a.status,
        };
      })
      .filter(Boolean) as BlindReviewerPaper[];
  };

  // ─── View 4D: track_analytics (using Claim-Trial Verdicts!) ───────────────
  const getTrackAnalytics = (): TrackAnalytics[] => {
    return tracks.map((t) => {
      const trackPapers = papers.filter((p) => p.track_id === t.track_id);
      const submitted = trackPapers.filter((p) => p.status === 'SUBMITTED').length;
      const underReview = trackPapers.filter((p) => p.status === 'UNDER_REVIEW').length;
      const rebuttal = trackPapers.filter((p) => p.status === 'REBUTTAL').length;
      const published = trackPapers.filter((p) => p.status === 'PUBLISHED').length;

      let accepted = 0;
      let qualified = 0;
      let rejected = 0;
      for (const p of trackPapers) {
        const trial = getPaperTrialResult(p.paper_id);
        if (trial.verdict === 'ACCEPTED') accepted++;
        else if (trial.verdict === 'ACCEPTED_QUALIFIED') qualified++;
        else if (trial.verdict === 'REJECTED') rejected++;
      }

      const totalDecided = accepted + qualified + rejected;
      const acceptanceRate =
        totalDecided > 0 ? Number((((accepted + qualified) / totalDecided) * 100).toFixed(1)) : null;

      return {
        track_id: t.track_id,
        track_name: t.track_name,
        total_papers: trackPapers.length,
        submitted_count: submitted,
        under_review_count: underReview,
        rebuttal_count: rebuttal,
        accepted_count: accepted,
        qualified_count: qualified,
        rejected_count: rejected,
        published_count: published,
        acceptance_rate_pct: acceptanceRate,
      };
    });
  };

  const value = useMemo(
    () => ({
      currentUser,
      users,
      setCurrentUser,
      setRole,
      tracks,
      papers,
      assignments,
      argumentNodes,
      argumentEdges,
      publications,
      getBlindReviewerPapers,
      getBlindArgumentsForPaper,
      getPaperTrialResult,
      getTrackAnalytics,
      submitPaper,
      assignReviewer,
      addClaim,
      fileAttack,
      fileRebuttal,
      narrowClaim,
      concedeClaim,
      addSupportNote,
      adjudicateCycle,
      publishPaper,
      verifyChain,
      simulateTamperChain,
      resetToSeedData,
      toasts,
      addToast,
      removeToast,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentUser, users, tracks, papers, assignments, argumentNodes, argumentEdges, publications, toasts]
  );

  return <AcademicContext.Provider value={value}>{children}</AcademicContext.Provider>;
}

export function useAcademic() {
  const context = useContext(AcademicContext);
  if (!context) {
    throw new Error('useAcademic must be used within an AcademicProvider');
  }
  return context;
}

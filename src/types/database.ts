export type UserRole = 'AUTHOR' | 'REVIEWER' | 'CHAIR';

export type PaperStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'REBUTTAL'
  | 'ACCEPTED'
  | 'ACCEPTED_QUALIFIED'
  | 'REJECTED'
  | 'PUBLISHED';

export type AssignmentStatus = 'ASSIGNED' | 'COMPLETED';

// ─── Formal Claim-Trial (Dung's Abstract Argumentation) ─────────────────────

export type ArgumentKind =
  | 'CLAIM'
  | 'NARROWING'
  | 'ATTACK'
  | 'REBUTTAL'
  | 'CONCESSION'
  | 'SUPPORT'
  | 'RULING';

export type AttackCategory =
  | 'COUNTER_EXAMPLE'
  | 'MISSING_ASSUMPTION'
  | 'MATH_FLAW'
  | 'STALE_BASELINE'
  | 'METHOD_GAP'
  | 'SCOPE_OVERREACH';

export type EdgeType = 'ATTACKS' | 'DEPENDS_ON' | 'REFINES';

export type DungLabel = 'IN' | 'OUT' | 'UNDECIDED' | 'SUPERSEDED';

export type TrialVerdict =
  | 'ACCEPTED'
  | 'ACCEPTED_QUALIFIED'
  | 'NEEDS_ADJUDICATION'
  | 'REJECTED';

export interface User {
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  affiliation: string;
  role: UserRole;
  joined_at: string;
}

export interface Track {
  track_id: string;
  track_name: string;
  description: string | null;
  min_score_threshold: number;
}

export interface Paper {
  paper_id: string;
  author_id: string;
  track_id: string;
  title: string;
  normalized_title: string;
  abstract: string;
  pdf_url: string | null;
  file_hash: string | null;
  status: PaperStatus;
  submitted_at: string;
  author?: User;
  track?: Track;
}

export interface ReviewAssignment {
  assignment_id: string;
  paper_id: string;
  reviewer_id: string;
  assigned_at: string;
  status: AssignmentStatus;
  paper?: Paper;
  reviewer?: User;
}

export interface ArgumentNode {
  arg_id: string;
  paper_id: string;
  author_user_id: string;
  kind: ArgumentKind;
  category: AttackCategory | null;
  code: string; // e.g. C1, C1', A1, R1, K1, G1
  body: string;
  is_core: boolean;
  narrowed_from_id: string | null;
  created_at: string;
}

export interface BlindArgumentNode {
  arg_id: string;
  paper_id: string;
  author_user_id: string | null;
  author_role: UserRole;
  display_name: string;
  kind: ArgumentKind;
  category: AttackCategory | null;
  code: string;
  body: string;
  is_core: boolean;
  narrowed_from_id: string | null;
  created_at: string;
  double_blind_active: boolean;
}

export interface ArgumentEdge {
  edge_id: string;
  paper_id: string;
  from_arg_id: string;
  to_arg_id: string;
  edge_type: EdgeType;
  created_at: string;
}

export interface LabeledArgument extends BlindArgumentNode {
  label: DungLabel;
  round: number;
  reason: string;
  defeated_by_dependency: boolean;
  superseded_by_id: string | null;
  superseded_by_code: string | null;
  attackers: string[]; // arg_ids attacking this node
  resolved_premises: string[]; // active arg_ids this node depends on
}

export interface SolverStepChange {
  arg_id: string;
  code: string;
  label: DungLabel;
  reason: string;
  defeated_by_dependency: boolean;
}

export interface SolverStep {
  round: number;
  summary: string;
  changes: SolverStepChange[];
}

export interface VerdictSummary {
  verdict: TrialVerdict;
  core_in: number;
  core_out: number;
  core_undecided: number;
  total_claims_in: number;
  total_claims_out: number;
  total_claims_undecided: number;
  narrowed_count: number;
  attack_count: number;
  cycle_count: number;
}

export interface PaperTrialResult {
  paper_id: string;
  nodes: LabeledArgument[];
  edges: ArgumentEdge[];
  steps: SolverStep[];
  cycles: string[][]; // cycles of arg codes, e.g. [['A2', 'R1']]
  cycle_arg_ids: string[][]; // cycles of arg_ids
  summary: VerdictSummary;
  verdict: TrialVerdict;
  rounds: number;
}

export interface Publication {
  pub_id: string;
  paper_id: string;
  doi_string: string;
  published_at: string;
  prev_block_hash: string;
  verdict_digest: string;
  verdict_summary: VerdictSummary;
  record_hash: string;
  paper?: Paper;
}

export interface BlindReviewerPaper {
  paper_id: string;
  track_id: string;
  track_name: string;
  title: string;
  abstract: string;
  pdf_url: string | null;
  status: PaperStatus;
  submitted_at: string;
  author_id: string | null;
  author_name: string;
  author_affiliation: string;
  double_blind_active: boolean;
  assignment_id?: string;
  assignment_status?: AssignmentStatus;
}

export interface TrackAnalytics {
  track_id: string;
  track_name: string;
  total_papers: number;
  submitted_count: number;
  under_review_count: number;
  rebuttal_count: number;
  accepted_count: number;
  qualified_count: number;
  rejected_count: number;
  published_count: number;
  acceptance_rate_pct: number | null;
}

export interface ChainVerificationReport {
  valid: boolean;
  total: number;
  tampered_count: number;
  tampered: Array<{
    pub_id: string;
    doi: string;
    issue: string;
    expected: string;
    actual: string;
  }>;
  message: string;
}

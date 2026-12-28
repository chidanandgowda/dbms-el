-- =============================================================================
-- Academic Peer-Review & Publication Management System
-- "Database-Enforced Academic Integrity via Formal Claim-Trial Semantics"
--
-- Core Innovations enforced directly in PostgreSQL:
--   1. Dung's Abstract Argumentation Framework (Claim-Trial Engine) replacing
--      numeric 1-10 scores with a PL/pgSQL fixed-point grounded-semantics solver
--      (IN / OUT / UNDECIDED + REFINES narrowing + DEPENDS_ON domino collapse).
--   2. Conflict of Interest (COI) trigger: self-review, institutional, & ring.
--   3. Double-blind SQL views stripping author identity on both papers and arguments.
--   4. SHA-256 deduplication + pg_trgm fuzzy title similarity warnings.
--   5. Hash-chained immutable ledger anchoring BOTH file_hash AND verdict_digest.
-- =============================================================================

-- 0. Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. Custom ENUM Types
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('AUTHOR', 'REVIEWER', 'CHAIR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE paper_status AS ENUM (
    'SUBMITTED', 'UNDER_REVIEW', 'REBUTTAL', 'ACCEPTED', 'ACCEPTED_QUALIFIED', 'REJECTED', 'PUBLISHED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE assignment_status AS ENUM ('ASSIGNED', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE argument_kind AS ENUM (
    'CLAIM', 'NARROWING', 'ATTACK', 'REBUTTAL', 'CONCESSION', 'SUPPORT', 'RULING'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attack_category AS ENUM (
    'COUNTER_EXAMPLE', 'MISSING_ASSUMPTION', 'MATH_FLAW', 'STALE_BASELINE', 'METHOD_GAP', 'SCOPE_OVERREACH'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE argument_edge_type AS ENUM ('ATTACKS', 'DEPENDS_ON', 'REFINES');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE dung_label AS ENUM ('IN', 'OUT', 'UNDECIDED', 'SUPERSEDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE trial_verdict AS ENUM (
    'ACCEPTED', 'ACCEPTED_QUALIFIED', 'NEEDS_ADJUDICATION', 'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Core Tables

CREATE TABLE IF NOT EXISTS users (
  user_id       UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name    TEXT        NOT NULL CHECK (char_length(first_name) >= 1),
  last_name     TEXT        NOT NULL CHECK (char_length(last_name)  >= 1),
  email         TEXT        NOT NULL UNIQUE CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  affiliation   TEXT        NOT NULL CHECK (char_length(affiliation) >= 2),
  role          user_role   NOT NULL DEFAULT 'AUTHOR',
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tracks (
  track_id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  track_name           TEXT         NOT NULL UNIQUE CHECK (char_length(track_name) >= 2),
  description          TEXT,
  min_score_threshold  NUMERIC(4,2) NOT NULL DEFAULT 5.00
);

CREATE TABLE IF NOT EXISTS papers (
  paper_id         UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id        UUID          NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  track_id         UUID          NOT NULL REFERENCES tracks(track_id) ON DELETE RESTRICT,
  title            TEXT          NOT NULL CHECK (char_length(title) >= 5),
  normalized_title TEXT          NOT NULL DEFAULT '',
  abstract         TEXT          NOT NULL CHECK (char_length(abstract) >= 20),
  pdf_url          TEXT,
  file_hash        TEXT          UNIQUE,
  status           paper_status  NOT NULL DEFAULT 'SUBMITTED',
  submitted_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CONSTRAINT uq_author_track_title UNIQUE (author_id, track_id, normalized_title)
);

CREATE INDEX IF NOT EXISTS idx_papers_author     ON papers(author_id);
CREATE INDEX IF NOT EXISTS idx_papers_track      ON papers(track_id);
CREATE INDEX IF NOT EXISTS idx_papers_status     ON papers(status);
CREATE INDEX IF NOT EXISTS idx_papers_hash       ON papers(file_hash);
CREATE INDEX IF NOT EXISTS idx_papers_title_trgm ON papers USING gin (normalized_title gin_trgm_ops);

CREATE TABLE IF NOT EXISTS review_assignments (
  assignment_id UUID              PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id      UUID              NOT NULL REFERENCES papers(paper_id) ON DELETE CASCADE,
  reviewer_id   UUID              NOT NULL REFERENCES users(user_id)   ON DELETE RESTRICT,
  assigned_at   TIMESTAMPTZ       NOT NULL DEFAULT now(),
  status        assignment_status NOT NULL DEFAULT 'ASSIGNED',
  CONSTRAINT uq_paper_reviewer UNIQUE (paper_id, reviewer_id)
);

CREATE INDEX IF NOT EXISTS idx_assignments_paper    ON review_assignments(paper_id);
CREATE INDEX IF NOT EXISTS idx_assignments_reviewer ON review_assignments(reviewer_id);

-- ─── Formal Claim-Trial Tables (Replaces legacy numeric reviews table) ──────

CREATE TABLE IF NOT EXISTS arguments (
  arg_id           UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id         UUID             NOT NULL REFERENCES papers(paper_id) ON DELETE CASCADE,
  author_user_id   UUID             NOT NULL REFERENCES users(user_id)   ON DELETE RESTRICT,
  kind             argument_kind    NOT NULL,
  category         attack_category,
  code             TEXT             NOT NULL CHECK (char_length(code) >= 1),
  body             TEXT             NOT NULL CHECK (char_length(body) >= 5),
  is_core          BOOLEAN          NOT NULL DEFAULT FALSE,
  narrowed_from_id UUID             REFERENCES arguments(arg_id) ON DELETE RESTRICT,
  created_at       TIMESTAMPTZ      NOT NULL DEFAULT now(),
  CONSTRAINT uq_paper_arg_code UNIQUE (paper_id, code),
  CONSTRAINT ck_attack_has_category CHECK (
    (kind = 'ATTACK' AND category IS NOT NULL) OR (kind != 'ATTACK' AND category IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_arguments_paper ON arguments(paper_id);
CREATE INDEX IF NOT EXISTS idx_arguments_kind  ON arguments(paper_id, kind);

CREATE TABLE IF NOT EXISTS argument_edges (
  edge_id      UUID               PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id     UUID               NOT NULL REFERENCES papers(paper_id)    ON DELETE CASCADE,
  from_arg_id  UUID               NOT NULL REFERENCES arguments(arg_id)   ON DELETE CASCADE,
  to_arg_id    UUID               NOT NULL REFERENCES arguments(arg_id)   ON DELETE CASCADE,
  edge_type    argument_edge_type NOT NULL,
  created_at   TIMESTAMPTZ        NOT NULL DEFAULT now(),
  CONSTRAINT ck_no_self_loop CHECK (from_arg_id != to_arg_id),
  CONSTRAINT uq_argument_edge UNIQUE (from_arg_id, to_arg_id, edge_type)
);

CREATE INDEX IF NOT EXISTS idx_arg_edges_paper ON argument_edges(paper_id);
CREATE INDEX IF NOT EXISTS idx_arg_edges_from  ON argument_edges(from_arg_id);
CREATE INDEX IF NOT EXISTS idx_arg_edges_to    ON argument_edges(to_arg_id);

-- ─── PUBLICATIONS (Hash-Chained Ledger with Verdict Digest) ─────────────────

CREATE TABLE IF NOT EXISTS publications (
  pub_id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id        UUID        NOT NULL UNIQUE REFERENCES papers(paper_id) ON DELETE RESTRICT,
  doi_string      TEXT        NOT NULL UNIQUE CHECK (doi_string ~ '^10\.\d{4,9}/[-._;()/:A-Za-z0-9]+$'),
  published_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  prev_block_hash TEXT        NOT NULL,
  verdict_digest  TEXT        NOT NULL,
  verdict_summary JSONB       NOT NULL DEFAULT '{}'::jsonb,
  record_hash     TEXT        NOT NULL
);

-- 3. Integrity Triggers & Functions

-- 3A. Auto-normalize title
CREATE OR REPLACE FUNCTION fn_normalize_paper_title()
RETURNS TRIGGER AS $$
BEGIN
  NEW.normalized_title := lower(regexp_replace(trim(NEW.title), '\s+', ' ', 'g'));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_normalize_title ON papers;
CREATE TRIGGER trg_normalize_title
  BEFORE INSERT OR UPDATE OF title ON papers
  FOR EACH ROW EXECUTE FUNCTION fn_normalize_paper_title();

-- 3B. Fuzzy title similarity warning (pg_trgm)
CREATE OR REPLACE FUNCTION fn_check_title_similarity()
RETURNS TRIGGER AS $$
DECLARE
  _similar RECORD;
BEGIN
  SELECT p.paper_id, p.title, similarity(p.normalized_title, NEW.normalized_title) AS sim
    INTO _similar
    FROM papers p
   WHERE p.paper_id != COALESCE(NEW.paper_id, '00000000-0000-0000-0000-000000000000')
     AND p.normalized_title % NEW.normalized_title
   ORDER BY sim DESC
   LIMIT 1;

  IF FOUND AND _similar.sim > 0.6 THEN
    RAISE WARNING 'TITLE_SIMILARITY_ALERT: %.0f%% similar to existing paper "%" (%)',
      _similar.sim * 100, _similar.title, _similar.paper_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_title_similarity ON papers;
CREATE TRIGGER trg_title_similarity
  BEFORE INSERT ON papers
  FOR EACH ROW EXECUTE FUNCTION fn_check_title_similarity();

-- 3C. Conflict of Interest (COI) Guard
CREATE OR REPLACE FUNCTION fn_check_coi()
RETURNS TRIGGER AS $$
DECLARE
  _paper      RECORD;
  _reviewer   RECORD;
  _ring_found BOOLEAN;
BEGIN
  SELECT p.*, u.affiliation AS author_affiliation, u.user_id AS author_uid
    INTO _paper
    FROM papers p
    JOIN users u ON u.user_id = p.author_id
   WHERE p.paper_id = NEW.paper_id;

  SELECT * INTO _reviewer FROM users WHERE user_id = NEW.reviewer_id;

  IF NEW.reviewer_id = _paper.author_uid THEN
    RAISE EXCEPTION 'COI_SELF_REVIEW: Reviewer "% %" cannot review their own paper "%".',
      _reviewer.first_name, _reviewer.last_name, _paper.title
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  IF lower(trim(_reviewer.affiliation)) = lower(trim(_paper.author_affiliation)) THEN
    RAISE EXCEPTION 'COI_INSTITUTIONAL: Reviewer "% %" shares affiliation "%" with author.',
      _reviewer.first_name, _reviewer.last_name, _reviewer.affiliation
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM papers p2
      JOIN review_assignments ra2 ON ra2.paper_id = p2.paper_id
     WHERE p2.author_id    = NEW.reviewer_id
       AND p2.track_id     = _paper.track_id
       AND ra2.reviewer_id = _paper.author_uid
       AND ra2.status      = 'ASSIGNED'
  ) INTO _ring_found;

  IF _ring_found THEN
    RAISE EXCEPTION 'COI_REVIEW_RING: Tit-for-tat detected — cross-assignment blocked.'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_coi_guard ON review_assignments;
CREATE TRIGGER trg_coi_guard
  BEFORE INSERT ON review_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_check_coi();

-- 3D. Auto-advance paper status on assignment
CREATE OR REPLACE FUNCTION fn_advance_paper_status()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE papers SET status = 'UNDER_REVIEW'
   WHERE paper_id = NEW.paper_id AND status = 'SUBMITTED';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_advance_status ON review_assignments;
CREATE TRIGGER trg_advance_status
  AFTER INSERT ON review_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_advance_paper_status();

-- 3E. Argument Graph Guard: enforce same-paper edges & Chair-only RULING nodes
CREATE OR REPLACE FUNCTION fn_validate_argument_node()
RETURNS TRIGGER AS $$
DECLARE
  _role user_role;
BEGIN
  SELECT role INTO _role FROM users WHERE user_id = NEW.author_user_id;
  IF NEW.kind = 'RULING' AND _role != 'CHAIR' THEN
    RAISE EXCEPTION 'CHAIR_ONLY: Only a Track Chair can insert a cycle-breaking RULING node.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_argument_node ON arguments;
CREATE TRIGGER trg_validate_argument_node
  BEFORE INSERT ON arguments
  FOR EACH ROW EXECUTE FUNCTION fn_validate_argument_node();

CREATE OR REPLACE FUNCTION fn_validate_argument_edge()
RETURNS TRIGGER AS $$
DECLARE
  _from_paper UUID;
  _to_paper   UUID;
BEGIN
  SELECT paper_id INTO _from_paper FROM arguments WHERE arg_id = NEW.from_arg_id;
  SELECT paper_id INTO _to_paper   FROM arguments WHERE arg_id = NEW.to_arg_id;
  IF _from_paper != NEW.paper_id OR _to_paper != NEW.paper_id THEN
    RAISE EXCEPTION 'CROSS_PAPER_EDGE: Arguments in an edge must belong to the same paper.'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_argument_edge ON argument_edges;
CREATE TRIGGER trg_validate_argument_edge
  BEFORE INSERT ON argument_edges
  FOR EACH ROW EXECUTE FUNCTION fn_validate_argument_edge();

-- Auto-complete assignment & transition paper to REBUTTAL when a reviewer files an ATTACK
CREATE OR REPLACE FUNCTION fn_on_attack_inserted()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.kind = 'ATTACK' THEN
    UPDATE review_assignments
       SET status = 'COMPLETED'
     WHERE paper_id = NEW.paper_id AND reviewer_id = NEW.author_user_id;
    UPDATE papers
       SET status = 'REBUTTAL'
     WHERE paper_id = NEW.paper_id AND status = 'UNDER_REVIEW';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_on_attack_inserted ON arguments;
CREATE TRIGGER trg_on_attack_inserted
  AFTER INSERT ON arguments
  FOR EACH ROW EXECUTE FUNCTION fn_on_attack_inserted();

-- 4. Dung's Grounded Semantics Solver (Fixed-Point PL/pgSQL Function)
-- Note: Implemented as a fixed-point loop rather than monotonic WITH RECURSIVE
-- because Caminada grounded labeling requires non-monotonic universal negation
-- ("IN iff ALL attackers are OUT and ALL DEPENDS_ON premises are IN").

CREATE OR REPLACE FUNCTION compute_grounded_labeling(p_paper_id UUID)
RETURNS TABLE (
  arg_id                 UUID,
  code                   TEXT,
  kind                   argument_kind,
  category               attack_category,
  body                   TEXT,
  is_core                BOOLEAN,
  label                  dung_label,
  round_num              INT,
  defeated_by_dependency BOOLEAN,
  reason                 TEXT
) AS $$
DECLARE
  _round   INT := 0;
  _changed BOOLEAN := TRUE;
  _cnt     INT;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _tmp_nodes (
    id         UUID PRIMARY KEY,
    code       TEXT,
    kind       argument_kind,
    category   attack_category,
    body       TEXT,
    is_core    BOOLEAN,
    lbl        dung_label,
    rnd        INT DEFAULT 0,
    dep_defeat BOOLEAN DEFAULT FALSE,
    reason     TEXT DEFAULT ''
  ) ON COMMIT DROP;
  TRUNCATE _tmp_nodes;

  -- Mark superseded nodes (refined via REFINES edge) and annotation nodes (CONCESSION / SUPPORT)
  INSERT INTO _tmp_nodes (id, code, kind, category, body, is_core, lbl, reason)
  SELECT
    a.arg_id, a.code, a.kind, a.category, a.body, a.is_core,
    CASE
      WHEN EXISTS (SELECT 1 FROM argument_edges e WHERE e.edge_type = 'REFINES' AND e.to_arg_id = a.arg_id)
        THEN 'SUPERSEDED'::dung_label
      WHEN a.kind IN ('CONCESSION', 'SUPPORT')
        THEN 'IN'::dung_label
      ELSE NULL
    END,
    CASE
      WHEN EXISTS (SELECT 1 FROM argument_edges e WHERE e.edge_type = 'REFINES' AND e.to_arg_id = a.arg_id)
        THEN 'Narrowed & replaced by refinement'
      WHEN a.kind = 'CONCESSION' THEN 'Author concession logged'
      WHEN a.kind = 'SUPPORT'    THEN 'Empirical support note'
      ELSE ''
    END
  FROM arguments a
  WHERE a.paper_id = p_paper_id;

  -- Resolve DEPENDS_ON edges through any REFINES chain (narrowing C1 -> C1' rescues C3!)
  CREATE TEMP TABLE IF NOT EXISTS _tmp_deps (
    child_id   UUID,
    premise_id UUID
  ) ON COMMIT DROP;
  TRUNCATE _tmp_deps;

  INSERT INTO _tmp_deps (child_id, premise_id)
  WITH RECURSIVE ref_chain AS (
    SELECT a.arg_id AS orig_id, a.arg_id AS curr_id
      FROM arguments a WHERE a.paper_id = p_paper_id
    UNION ALL
    SELECT rc.orig_id, e.from_arg_id
      FROM ref_chain rc
      JOIN argument_edges e ON e.to_arg_id = rc.curr_id AND e.edge_type = 'REFINES'
     WHERE e.paper_id = p_paper_id
  ),
  latest_ref AS (
    SELECT rc.orig_id, rc.curr_id AS active_id
      FROM ref_chain rc
     WHERE NOT EXISTS (
       SELECT 1 FROM argument_edges e2 WHERE e2.to_arg_id = rc.curr_id AND e2.edge_type = 'REFINES'
     )
  )
  SELECT DISTINCT e.from_arg_id, lr.active_id
    FROM argument_edges e
    JOIN latest_ref lr ON lr.orig_id = e.to_arg_id
   WHERE e.paper_id = p_paper_id
     AND e.edge_type = 'DEPENDS_ON'
     AND e.from_arg_id != lr.active_id;

  -- Fixed-point iteration
  WHILE _changed LOOP
    _changed := FALSE;
    _round := _round + 1;

    -- Pass 1a: OUT via IN attacker
    UPDATE _tmp_nodes n
       SET lbl = 'OUT', rnd = _round, dep_defeat = FALSE,
           reason = 'Defeated by active attacker'
     WHERE n.lbl IS NULL
       AND EXISTS (
         SELECT 1
           FROM argument_edges e
           JOIN _tmp_nodes att ON att.id = e.from_arg_id
          WHERE e.paper_id = p_paper_id
            AND e.edge_type = 'ATTACKS'
            AND e.to_arg_id = n.id
            AND att.lbl = 'IN'
       );
    GET DIAGNOSTICS _cnt = ROW_COUNT;
    IF _cnt > 0 THEN _changed := TRUE; END IF;

    -- Pass 1b: OUT via domino premise collapse
    UPDATE _tmp_nodes n
       SET lbl = 'OUT', rnd = _round, dep_defeat = TRUE,
           reason = 'Domino collapse: prerequisite defeated'
     WHERE n.lbl IS NULL
       AND EXISTS (
         SELECT 1
           FROM _tmp_deps d
           JOIN _tmp_nodes p ON p.id = d.premise_id
          WHERE d.child_id = n.id AND p.lbl = 'OUT'
       );
    GET DIAGNOSTICS _cnt = ROW_COUNT;
    IF _cnt > 0 THEN _changed := TRUE; END IF;

    -- Pass 2: IN iff ALL active attackers are OUT and ALL premises are IN
    UPDATE _tmp_nodes n
       SET lbl = 'IN', rnd = _round, dep_defeat = FALSE,
           reason = 'Undefeated under grounded semantics'
     WHERE n.lbl IS NULL
       AND NOT EXISTS (
         SELECT 1
           FROM argument_edges e
           JOIN _tmp_nodes att ON att.id = e.from_arg_id
          WHERE e.paper_id = p_paper_id
            AND e.edge_type = 'ATTACKS'
            AND e.to_arg_id = n.id
            AND att.lbl IS DISTINCT FROM 'OUT'
            AND att.lbl IS DISTINCT FROM 'SUPERSEDED'
       )
       AND NOT EXISTS (
         SELECT 1
           FROM _tmp_deps d
           JOIN _tmp_nodes p ON p.id = d.premise_id
          WHERE d.child_id = n.id AND p.lbl IS DISTINCT FROM 'IN'
       );
    GET DIAGNOSTICS _cnt = ROW_COUNT;
    IF _cnt > 0 THEN _changed := TRUE; END IF;
  END LOOP;

  -- Remaining unlabeled nodes are trapped in (or downstream of) an unresolved cycle
  UPDATE _tmp_nodes
     SET lbl = 'UNDECIDED', rnd = _round,
         reason = 'Unresolved mutual-attack cycle — Chair adjudication required'
   WHERE lbl IS NULL;

  RETURN QUERY
  SELECT n.id, n.code, n.kind, n.category, n.body, n.is_core, n.lbl, n.rnd, n.dep_defeat, n.reason
    FROM _tmp_nodes n
   ORDER BY n.code;
END;
$$ LANGUAGE plpgsql;

-- 5. Hash-Chained Ledger Trigger (Anchors file_hash + verdict_digest!)
CREATE OR REPLACE FUNCTION fn_hash_chain_publication()
RETURNS TRIGGER AS $$
DECLARE
  _prev_hash TEXT;
  _file_hash TEXT;
  _payload   TEXT;
  _verdict   TEXT;
  _core_in   INT;
  _undecided INT;
BEGIN
  SELECT record_hash INTO _prev_hash
    FROM publications
   ORDER BY published_at DESC, pub_id DESC
   LIMIT 1;
  IF _prev_hash IS NULL THEN _prev_hash := 'GENESIS'; END IF;

  SELECT file_hash INTO _file_hash FROM papers WHERE paper_id = NEW.paper_id;
  IF _file_hash IS NULL THEN
    RAISE EXCEPTION 'PUBLICATION_ERROR: Paper has no file_hash.'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  -- Guard against publishing deadlocked or rejected Claim Trials
  SELECT
    COUNT(*) FILTER (WHERE kind IN ('CLAIM','NARROWING') AND is_core AND label = 'IN'),
    COUNT(*) FILTER (WHERE label = 'UNDECIDED')
    INTO _core_in, _undecided
    FROM compute_grounded_labeling(NEW.paper_id);

  IF _undecided > 0 THEN
    RAISE EXCEPTION 'TRIAL_DEADLOCK: Cannot publish a paper with UNDECIDED attack cycles.'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF _core_in = 0 THEN
    RAISE EXCEPTION 'TRIAL_REJECTED: Cannot publish a paper whose core claims were all defeated.'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  NEW.prev_block_hash := _prev_hash;
  _payload := _prev_hash || _file_hash || NEW.verdict_digest || NEW.doi_string || NEW.published_at::text;
  NEW.record_hash := encode(digest(_payload, 'sha256'), 'hex');

  UPDATE papers SET status = 'PUBLISHED' WHERE paper_id = NEW.paper_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_hash_chain ON publications;
CREATE TRIGGER trg_hash_chain
  BEFORE INSERT ON publications
  FOR EACH ROW EXECUTE FUNCTION fn_hash_chain_publication();

-- 6. Double-Blind & Analytics Views

CREATE OR REPLACE VIEW blind_reviewer_papers AS
SELECT
  p.paper_id, p.track_id, t.track_name, p.title, p.abstract, p.pdf_url, p.status, p.submitted_at,
  CASE WHEN p.status != 'PUBLISHED' THEN NULL ELSE p.author_id END AS author_id,
  CASE WHEN p.status != 'PUBLISHED' THEN '████████'
       ELSE (SELECT first_name || ' ' || last_name FROM users WHERE user_id = p.author_id) END AS author_name,
  CASE WHEN p.status != 'PUBLISHED' THEN '████████'
       ELSE (SELECT affiliation FROM users WHERE user_id = p.author_id) END AS author_affiliation,
  (p.status != 'PUBLISHED') AS double_blind_active
FROM papers p
JOIN tracks t ON t.track_id = p.track_id;

CREATE OR REPLACE VIEW blind_paper_arguments AS
SELECT
  a.arg_id, a.paper_id, a.kind, a.category, a.code, a.body, a.is_core, a.narrowed_from_id, a.created_at,
  CASE WHEN p.status != 'PUBLISHED' THEN NULL ELSE a.author_user_id END AS author_user_id,
  u.role AS author_role,
  CASE
    WHEN p.status != 'PUBLISHED' AND u.role = 'AUTHOR' THEN 'Author (Blind)'
    WHEN p.status != 'PUBLISHED' AND u.role = 'REVIEWER' THEN 'Reviewer #' || COALESCE((
      SELECT rn FROM (
        SELECT ra2.reviewer_id, ROW_NUMBER() OVER (ORDER BY ra2.assigned_at) AS rn
          FROM review_assignments ra2 WHERE ra2.paper_id = a.paper_id
      ) numbered WHERE numbered.reviewer_id = a.author_user_id LIMIT 1
    ), 1)::text
    WHEN p.status != 'PUBLISHED' AND u.role = 'CHAIR' THEN 'Track Chair'
    ELSE u.first_name || ' ' || u.last_name
  END AS display_name,
  (p.status != 'PUBLISHED') AS double_blind_active
FROM arguments a
JOIN users u ON u.user_id = a.author_user_id
JOIN papers p ON p.paper_id = a.paper_id;

-- 7. Hash-Chain Verification RPC (verifies BOTH record_hash AND prev_block_hash)
CREATE OR REPLACE FUNCTION verify_publication_chain()
RETURNS JSON AS $$
DECLARE
  _rec       RECORD;
  _expected  TEXT;
  _prev_hash TEXT := 'GENESIS';
  _total     INT := 0;
  _tampered  JSON[] := ARRAY[]::JSON[];
BEGIN
  FOR _rec IN
    SELECT pub.*, p.file_hash
      FROM publications pub
      JOIN papers p ON p.paper_id = pub.paper_id
     ORDER BY pub.published_at ASC, pub.pub_id ASC
  LOOP
    _total := _total + 1;
    IF _rec.prev_block_hash != _prev_hash THEN
      _tampered := array_append(_tampered, json_build_object(
        'pub_id', _rec.pub_id, 'doi', _rec.doi_string,
        'issue', 'prev_block_hash mismatch', 'expected', _prev_hash, 'actual', _rec.prev_block_hash
      ));
    END IF;

    _expected := encode(
      digest(_rec.prev_block_hash || _rec.file_hash || _rec.verdict_digest || _rec.doi_string || _rec.published_at::text, 'sha256'),
      'hex'
    );
    IF _rec.record_hash != _expected THEN
      _tampered := array_append(_tampered, json_build_object(
        'pub_id', _rec.pub_id, 'doi', _rec.doi_string,
        'issue', 'record_hash mismatch', 'expected', _expected, 'actual', _rec.record_hash
      ));
    END IF;
    _prev_hash := _rec.record_hash;
  END LOOP;

  RETURN json_build_object(
    'valid', array_length(_tampered, 1) IS NULL,
    'total', _total,
    'tampered_count', COALESCE(array_length(_tampered, 1), 0),
    'tampered', COALESCE(to_json(_tampered), '[]'::json),
    'message', CASE WHEN array_length(_tampered, 1) IS NULL
                    THEN 'Chain & Claim Verdicts Intact — 0 Tampered Records'
                    ELSE 'ALERT: ' || array_length(_tampered, 1) || ' integrity violation(s) detected!' END
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Row-Level Security (RLS)
ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracks             ENABLE ROW LEVEL SECURITY;
ALTER TABLE papers             ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE arguments          ENABLE ROW LEVEL SECURITY;
ALTER TABLE argument_edges     ENABLE ROW LEVEL SECURITY;
ALTER TABLE publications       ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_read_all"        ON users FOR SELECT USING (true);
CREATE POLICY "tracks_read_all"       ON tracks FOR SELECT USING (true);
CREATE POLICY "papers_published_read" ON papers FOR SELECT USING (status = 'PUBLISHED');
CREATE POLICY "papers_author_all"     ON papers FOR ALL USING (author_id = auth.uid());
CREATE POLICY "papers_chair_read"     ON papers FOR SELECT USING (EXISTS (SELECT 1 FROM users WHERE user_id = auth.uid() AND role = 'CHAIR'));
CREATE POLICY "papers_reviewer_read"  ON papers FOR SELECT USING (EXISTS (SELECT 1 FROM review_assignments ra WHERE ra.paper_id = papers.paper_id AND ra.reviewer_id = auth.uid()));
CREATE POLICY "assignments_chair_all" ON review_assignments FOR ALL USING (EXISTS (SELECT 1 FROM users WHERE user_id = auth.uid() AND role = 'CHAIR'));
CREATE POLICY "assignments_rev_read"  ON review_assignments FOR SELECT USING (reviewer_id = auth.uid());
CREATE POLICY "args_read" ON arguments FOR SELECT USING (
  EXISTS (SELECT 1 FROM users WHERE user_id = auth.uid() AND role = 'CHAIR')
  OR author_user_id = auth.uid()
  OR EXISTS (SELECT 1 FROM papers p WHERE p.paper_id = arguments.paper_id AND p.status = 'PUBLISHED')
);
CREATE POLICY "args_insert_own"       ON arguments FOR INSERT WITH CHECK (author_user_id = auth.uid());
CREATE POLICY "edges_read"            ON argument_edges FOR SELECT USING (true);
CREATE POLICY "edges_insert"          ON argument_edges FOR INSERT WITH CHECK (true);
CREATE POLICY "publications_read_all" ON publications FOR SELECT USING (true);
CREATE POLICY "publications_chair_in" ON publications FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM users WHERE user_id = auth.uid() AND role = 'CHAIR'));

CREATE INDEX IF NOT EXISTS idx_publications_chain ON publications(published_at ASC, pub_id ASC);
CREATE INDEX IF NOT EXISTS idx_users_affiliation  ON users(lower(affiliation));
CREATE INDEX IF NOT EXISTS idx_users_role         ON users(role);

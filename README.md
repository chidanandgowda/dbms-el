# Scholarly — Formal Claim-Trial Peer-Review & Publication System
**"Kill 1–10 Numeric Scores · Database-Enforced Academic Integrity via Dung's Argumentation Theory"**

> Built with **Next.js 15 (App Router, TypeScript)**, **Tailwind CSS**, and **PostgreSQL / Supabase**.

---

## Why This Project Is Different

Traditional peer-review systems collapse complex scientific truth into meaningless `1–10` sliders and binary `Accept / Reject` stamps. **Scholarly** replaces numeric scoring entirely with a **Formal Claim-Trial Engine** rooted in **Phan Minh Dung's Abstract Argumentation Framework (1995)**:

1. **Atomic Claims Instead of Scores** — Authors register falsifiable claims (`C1`, `C2`, `C3`…) and logical dependencies (`C3 DEPENDS_ON C1`) at submission time.
2. **Structured Attacks & Domino Collapse** — Reviewers file typed, falsifiable attacks (`SCOPE_OVERREACH`, `COUNTER_EXAMPLE`, `MATH_FLAW`, `STALE_BASELINE`, etc.) targeting specific claims. If a prerequisite claim falls (`OUT`), dependent claims **domino-collapse automatically**.
3. **Scope Narrowing Instead of Hand-Waving** — Authors can **Rebut**, **Concede**, or **Narrow** a defeated broad claim (`C1 → C1'`). Narrowing resolves dependent premises dynamically—rescuing downstream claims without hiding the original defeat!
4. **Caminada Grounded Semantics (Fixed-Point Solver)** — Implemented in both [`src/lib/dung.ts`](file:///c:/All%20projects/DBMS/src/lib/dung.ts) and PostgreSQL PL/pgSQL (`compute_grounded_labeling()` in [`supabase/schema.sql`](file:///c:/All%20projects/DBMS/supabase/schema.sql)). Deterministically labels every argument **`IN`**, **`OUT`**, **`UNDECIDED`**, or **`SUPERSEDED`**—with a live **step-by-step animated playback**.
5. **Mutual-Attack Cycle Adjudication** — Deadlocked attack cycles (`A2 ↔ R1`) become `UNDECIDED` and **block publication** until a Track Chair inserts a tie-breaking `RULING` node.
6. **Verdict-Anchored Hash Chain** — Every published paper stores a **Qualified Truth Graph** whose SHA-256 `verdict_digest` is chained right alongside `file_hash` in the publication ledger. Mutating a claim post-publication immediately breaks `Verify Chain`!

Retained DBMS integrity pillars:
- **COI Guard Trigger (`trg_coi_guard`)**: blocks self-review, institutional conflicts, and tit-for-tat review rings.
- **Double-Blind SQL Views (`blind_reviewer_papers` & `blind_paper_arguments`)**: physically strip `author_id` and mask names on both manuscripts and Claim-Trial nodes.
- **SHA-256 Deduplication (`UNIQUE(file_hash)`) + `pg_trgm` title similarity warnings**.

---

## Running Locally

```bash
pnpm install
pnpm run dev
```

Open **[http://localhost:3000](http://localhost:3000)**.

*(Runs out-of-the-box with an in-browser engine mirroring `supabase/schema.sql` and seeded with 5 live Claim-Trial scenarios.)*

---

## 3-Minute Demo Script (Showstopper Walkthrough)

1. **Public Ledger (`/ledger`) — Qualified Truth Graphs & Verdict Tamper Detection**
   - Point out **Paper #1 (Sparse Attention)** is published as **`Qualified Accept`** (`3 IN · 1 OUT · 1 Narrowed`), while **Paper #2 (CausalDB)** is **`Full Accept`** (`3 IN`).
   - Click **"View Truth Graph"** on Sparse Attention to show the scoped claim `C3 → C3'` and defeated `C4`.
   - Click **"Verify Chain"** → green banner confirming both PDF hashes and **`verdict_digest`** are intact.
   - Click **"Tamper Claim"** → click **"Verify Chain"** again → red alert catches **`verdict_digest mismatch`**, then click **Reset**.

2. **Live Domino Collapse & Resurrection (`/reviewer` → `/author`)**
   - Switch persona to **Author → Amara Okonkwo** and open **Author Portal → Paper #3 (ARIA-Chart) → Open Claim Trial**.
   - Click **"Play Trace"** on the graph: watch `A1` defeat `C1` in Round 2, then **watch `C3` domino-collapse to `OUT` in Round 3** (`Rejected`).
   - Click **"Narrow Scope"** on `C1` (e.g., restricting the 62% gain to static bar/line charts) → commit → watch **`C1'` become `IN` AND `C3` automatically resurrect**, flipping the paper live from **`Rejected` → `Qualified Accept`**!
   - Switch to **Reviewer → Priya Sharma** and click **"Inspect DB Payload"** to prove `blind_paper_arguments` strips author identities at the view layer.

3. **Cycle Deadlock & Chair Adjudication (`/chair`)**
   - Switch persona to **Chair → Elena Vasquez**.
   - Click **"Self-Review"**, **"Same Institution"**, and **"Review Ring"** to demonstrate `trg_coi_guard`.
   - On **Paper #4 (FedGMR)**, point out the **`Cycle Deadlock (A2 ↔ R1)`** blocking **`Publish Verdict`**.
   - Click **"Uphold R1 (Defeat A2)"** (or vice versa) to insert a Chair `RULING` node `G1` → watch the deadlock snap out of `UNDECIDED` and unlock **`Publish Verdict`**!

---

## Connecting to Live Supabase (Optional)

1. Run [`supabase/schema.sql`](file:///c:/All%20projects/DBMS/supabase/schema.sql) in Supabase SQL Editor.
2. Run [`supabase/seed.sql`](file:///c:/All%20projects/DBMS/supabase/seed.sql) to load the synchronized Claim-Trial seed data.
3. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`.

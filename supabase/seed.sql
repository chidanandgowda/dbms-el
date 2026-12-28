-- =============================================================================
-- Seed Data for Formal Claim-Trial Peer-Review & Publication System
-- Synchronized with src/lib/seed-data.ts
-- =============================================================================

INSERT INTO users (user_id, first_name, last_name, email, affiliation, role, joined_at) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Amara',  'Okonkwo', 'amara.okonkwo@mit.edu',       'Massachusetts Institute of Technology', 'AUTHOR',   '2025-01-15T09:00:00Z'),
  ('a0000000-0000-0000-0000-000000000002', 'Liang',  'Chen',    'liang.chen@tsinghua.edu.cn',  'Tsinghua University',                   'AUTHOR',   '2025-02-20T10:30:00Z'),
  ('b0000000-0000-0000-0000-000000000001', 'Priya',  'Sharma',  'priya.sharma@ethz.ch',        'ETH Zürich',                            'REVIEWER', '2024-11-01T08:00:00Z'),
  ('b0000000-0000-0000-0000-000000000002', 'Marcus', 'Weber',   'marcus.weber@tum.de',         'Technical University of Munich',        'REVIEWER', '2024-12-10T14:00:00Z'),
  ('c0000000-0000-0000-0000-000000000001', 'Elena',  'Vasquez', 'elena.vasquez@stanford.edu',  'Stanford University',                   'CHAIR',    '2024-06-01T06:00:00Z'),
  ('a0000000-0000-0000-0000-000000000003', 'Tobias', 'Richter', 'tobias.richter@tum.de',       'Technical University of Munich',        'AUTHOR',   '2025-03-05T11:00:00Z')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO tracks (track_id, track_name, description, min_score_threshold) VALUES
  ('d0000000-0000-0000-0000-000000000001', 'Machine Learning & AI',            'Original research in learning, architectures, and AI safety.', 6.00),
  ('d0000000-0000-0000-0000-000000000002', 'Distributed Systems & Databases',  'Advances in consensus, storage engines, and distributed data.', 5.50),
  ('d0000000-0000-0000-0000-000000000003', 'Human-Computer Interaction',       'Studies in UX, accessibility, and computational design.',       5.00)
ON CONFLICT (track_id) DO NOTHING;

INSERT INTO papers (paper_id, author_id, track_id, title, abstract, pdf_url, file_hash, status, submitted_at) VALUES
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   'Attention Is All You Need: Revisiting Sparse Transformer Architectures for Long-Context Genomics',
   'We present a novel sparse attention mechanism that achieves linear-time complexity for genomic sequence modeling. Our approach introduces locality-sensitive hashing into the multi-head attention framework, reducing memory footprint by 94% while maintaining competitive accuracy on the GenomeBench-2025 suite.',
   'https://storage.supabase.co/papers/e001_sparse_attention.pdf',
   'a3f7c2b1d9e4f5a6b8c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2', 'PUBLISHED', '2025-06-15T14:22:00Z'),

  ('e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002',
   'CausalDB: A Causally Consistent Distributed Database with Sub-Millisecond Cross-Region Commits',
   'We introduce CausalDB, a geo-distributed database that provides causal consistency with commit latencies under 800 microseconds across continental regions and demonstrates 3.2× throughput improvement over existing causal stores.',
   'https://storage.supabase.co/papers/e002_causaldb.pdf',
   'b4a8d3c2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4', 'PUBLISHED', '2025-05-28T09:45:00Z'),

  ('e0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000003',
   'Designing Accessible Data Dashboards: A Mixed-Methods Study with Screen Reader Users',
   'This mixed-methods study investigates accessibility barriers faced by blind and low-vision users interacting with modern data dashboards, proposing the ARIA-Chart framework that improves task completion rates by 62%.',
   'https://storage.supabase.co/papers/e003_accessible_dashboards.pdf',
   'c5b9e4d3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5', 'UNDER_REVIEW', '2025-08-10T16:30:00Z'),

  ('e0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001',
   'Federated Continual Learning Under Non-IID Data Drift with Gradient Memory Replay',
   'We address federated continual learning under severe non-IID drift via Federated Gradient Memory Replay (FedGMR), reducing catastrophic forgetting by 41% compared to FedAvg with EWC.',
   'https://storage.supabase.co/papers/e004_fedgmr.pdf',
   'd6c0f5e4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6', 'REBUTTAL', '2025-07-22T11:15:00Z'),

  ('e0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000002',
   'Adaptive Consensus: Byzantine Fault Tolerance with Dynamic Validator Committees',
   'We propose Adaptive Consensus, scaling Byzantine fault-tolerant validator committees between f+1 and 3f+1 under partial synchrony with formal verification in TLA+.',
   'https://storage.supabase.co/papers/e005_adaptive_consensus.pdf',
   'e7d1a6f5b4c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7', 'SUBMITTED', '2025-09-01T08:00:00Z')
ON CONFLICT (paper_id) DO NOTHING;

INSERT INTO review_assignments (assignment_id, paper_id, reviewer_id, assigned_at, status) VALUES
  ('f0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', '2025-06-20T10:00:00Z', 'COMPLETED'),
  ('f0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', '2025-06-20T10:05:00Z', 'COMPLETED'),
  ('f0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', '2025-06-05T09:00:00Z', 'COMPLETED'),
  ('f0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', '2025-06-05T09:05:00Z', 'COMPLETED'),
  ('f0000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', '2025-08-20T14:00:00Z', 'ASSIGNED'),
  ('f0000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', '2025-08-20T14:05:00Z', 'ASSIGNED'),
  ('f0000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', '2025-07-30T10:00:00Z', 'COMPLETED'),
  ('f0000000-0000-0000-0000-000000000008', 'e0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000002', '2025-07-30T10:05:00Z', 'COMPLETED')
ON CONFLICT (assignment_id) DO NOTHING;

-- Claim-Trial Arguments
INSERT INTO arguments (arg_id, paper_id, author_user_id, kind, category, code, body, is_core, narrowed_from_id, created_at) VALUES
  -- Paper 1 (Qualified Accept)
  ('11000000-0000-0000-0000-000000000101', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'CLAIM',     NULL,             'C1',  'LSH sparse attention reduces peak memory footprint by 94% on GenomeBench-2025.', true, NULL, '2025-06-15T14:22:10Z'),
  ('11000000-0000-0000-0000-000000000102', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'CLAIM',     NULL,             'C2',  'Achieves linear O(n) sequence complexity with less than 0.5% accuracy drop versus dense attention.', true, NULL, '2025-06-15T14:22:20Z'),
  ('11000000-0000-0000-0000-000000000103', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'CLAIM',     NULL,             'C3',  'The sparse hashing layout generalizes seamlessly to arbitrary long-context NLP and audio tasks.', false, NULL, '2025-06-15T14:22:30Z'),
  ('11000000-0000-0000-0000-000000000104', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'CLAIM',     NULL,             'C4',  'Outperforms FlashAttention-2 in wall-clock training throughput on multi-modal streams.', false, NULL, '2025-06-15T14:22:40Z'),
  ('11000000-0000-0000-0000-000000000105', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'ATTACK',    'SCOPE_OVERREACH','A1',  'Experiments cover only genomic sequences; zero NLP or audio benchmarks validate cross-domain generalization.', false, NULL, '2025-07-01T11:00:00Z'),
  ('11000000-0000-0000-0000-000000000106', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'NARROWING', NULL,             'C3''', 'Scoped claim: the sparse hashing layout generalizes across genomic and protein-folding sequence families (NLP/audio untested).', false, '11000000-0000-0000-0000-000000000103', '2025-07-05T09:15:00Z'),
  ('11000000-0000-0000-0000-000000000107', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'ATTACK',    'STALE_BASELINE', 'A2',  'Wall-clock comparison targets FlashAttention-1 rather than FlashAttention-2; throughput claim is unsupported.', false, NULL, '2025-07-02T15:30:00Z'),

  -- Paper 2 (Full Accept)
  ('11000000-0000-0000-0000-000000000201', 'e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'CLAIM',     NULL,                'C1', 'CausalDB commits geo-distributed causal transactions in under 800 microseconds across 15 regions.', true, NULL, '2025-05-28T09:45:10Z'),
  ('11000000-0000-0000-0000-000000000202', 'e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'CLAIM',     NULL,                'C2', 'Sustains 3.2× higher throughput than existing causal stores on the multi-cloud TPC-C workload.', true, NULL, '2025-05-28T09:45:20Z'),
  ('11000000-0000-0000-0000-000000000203', 'e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'CLAIM',     NULL,                'C3', 'Dependency-tracking vectors compress to O(1) constant space under bounded clock skew.', false, NULL, '2025-05-28T09:45:30Z'),
  ('11000000-0000-0000-0000-000000000204', 'e0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'ATTACK',    'MISSING_ASSUMPTION','A1', 'Constant-space Lemma 3 assumes clock skew stays under 50ms without addressing NTP drift spikes.', false, NULL, '2025-06-18T10:00:00Z'),
  ('11000000-0000-0000-0000-000000000205', 'e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'REBUTTAL',  NULL,                'R1', 'Section 4.1 enforces a TrueTime-style commit-wait fence and epochs roll over safely when skew exceeds 50ms (Appendix B proof).', false, NULL, '2025-06-21T12:00:00Z'),

  -- Paper 3 (Domino collapse demo)
  ('11000000-0000-0000-0000-000000000301', 'e0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'CLAIM',  NULL,             'C1', 'ARIA-Chart improves screen-reader task completion rates by 62% across all commercial BI dashboard types.', true, NULL, '2025-08-10T16:30:10Z'),
  ('11000000-0000-0000-0000-000000000302', 'e0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'CLAIM',  NULL,             'C2', '7 recurring DOM focus-trap patterns account for the majority of assistive technology failures in web charts.', false, NULL, '2025-08-10T16:30:20Z'),
  ('11000000-0000-0000-0000-000000000303', 'e0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'CLAIM',  NULL,             'C3', 'Adopting ARIA-Chart brings enterprise analytics suites into compliance with WCAG-AAA cognitive-load thresholds.', true, NULL, '2025-08-10T16:30:30Z'),
  ('11000000-0000-0000-0000-000000000304', 'e0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', 'ATTACK', 'SCOPE_OVERREACH','A1', 'Evaluation only tested static bar and line charts; real-time streaming canvases and geospatial maps were omitted.', false, NULL, '2025-08-22T10:15:00Z'),

  -- Paper 4 (Mutual attack cycle A2 <-> R1 deadlock)
  ('11000000-0000-0000-0000-000000000401', 'e0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'CLAIM',    NULL,             'C1', 'Random-projection gradient memory satisfies (ε,δ)-differential privacy without a trusted aggregator.', true, NULL, '2025-07-22T11:15:10Z'),
  ('11000000-0000-0000-0000-000000000402', 'e0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'CLAIM',    NULL,             'C2', 'FedGMR cuts catastrophic forgetting by 41% compared to FedAvg+EWC under non-IID drift.', true, NULL, '2025-07-22T11:15:20Z'),
  ('11000000-0000-0000-0000-000000000403', 'e0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'CLAIM',    NULL,             'C3', 'Per-round communication overhead remains within 1.3× FedAvg across heterogeneous clients.', false, NULL, '2025-07-22T11:15:30Z'),
  ('11000000-0000-0000-0000-000000000404', 'e0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 'ATTACK',   'MATH_FLAW',      'A1', 'Sensitivity bound in Appendix C applies per-epoch clipping; unclipped intermediate gradients violate pure (ε,δ)-DP.', false, NULL, '2025-08-10T09:30:00Z'),
  ('11000000-0000-0000-0000-000000000405', 'e0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'REBUTTAL', NULL,             'R1', 'Only the post-epoch projected delta leaves the client device, so intermediate steps never cross the trust boundary (Lemma 4).', false, NULL, '2025-08-17T14:30:00Z'),
  ('11000000-0000-0000-0000-000000000406', 'e0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 'ATTACK',   'COUNTER_EXAMPLE','A2', 'Even projected deltas leak class membership across repeated rounds; composition theorem breaks if participation is correlated.', false, NULL, '2025-08-19T10:00:00Z'),

  -- Paper 5 (Fresh submission)
  ('11000000-0000-0000-0000-000000000501', 'e0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000003', 'CLAIM', NULL, 'C1', 'Dynamic validator scaling between f+1 and 3f+1 preserves BFT safety under partial synchrony (verified in TLA+).', true, NULL, '2025-09-01T08:00:10Z'),
  ('11000000-0000-0000-0000-000000000502', 'e0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000003', 'CLAIM', NULL, 'C2', 'Reduces consensus message overhead by 58% during fault-free epochs relative to static HotStuff.', false, NULL, '2025-09-01T08:00:20Z')
ON CONFLICT (arg_id) DO NOTHING;

INSERT INTO argument_edges (edge_id, paper_id, from_arg_id, to_arg_id, edge_type, created_at) VALUES
  ('22000000-0000-0000-0000-000000000101', 'e0000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000105', '11000000-0000-0000-0000-000000000103', 'ATTACKS',    '2025-07-01T11:00:00Z'),
  ('22000000-0000-0000-0000-000000000102', 'e0000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000106', '11000000-0000-0000-0000-000000000103', 'REFINES',    '2025-07-05T09:15:00Z'),
  ('22000000-0000-0000-0000-000000000103', 'e0000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000107', '11000000-0000-0000-0000-000000000104', 'ATTACKS',    '2025-07-02T15:30:00Z'),
  ('22000000-0000-0000-0000-000000000104', 'e0000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000102', '11000000-0000-0000-0000-000000000101', 'DEPENDS_ON', '2025-06-15T14:22:25Z'),

  ('22000000-0000-0000-0000-000000000201', 'e0000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000202', '11000000-0000-0000-0000-000000000201', 'DEPENDS_ON', '2025-05-28T09:45:25Z'),
  ('22000000-0000-0000-0000-000000000202', 'e0000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000204', '11000000-0000-0000-0000-000000000203', 'ATTACKS',    '2025-06-18T10:00:00Z'),
  ('22000000-0000-0000-0000-000000000203', 'e0000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000205', '11000000-0000-0000-0000-000000000204', 'ATTACKS',    '2025-06-21T12:00:00Z'),

  ('22000000-0000-0000-0000-000000000301', 'e0000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000303', '11000000-0000-0000-0000-000000000301', 'DEPENDS_ON', '2025-08-10T16:30:35Z'),
  ('22000000-0000-0000-0000-000000000302', 'e0000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000304', '11000000-0000-0000-0000-000000000301', 'ATTACKS',    '2025-08-22T10:15:00Z'),

  ('22000000-0000-0000-0000-000000000401', 'e0000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000403', '11000000-0000-0000-0000-000000000402', 'DEPENDS_ON', '2025-07-22T11:15:35Z'),
  ('22000000-0000-0000-0000-000000000402', 'e0000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000404', '11000000-0000-0000-0000-000000000401', 'ATTACKS',    '2025-08-10T09:30:00Z'),
  ('22000000-0000-0000-0000-000000000403', 'e0000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000405', '11000000-0000-0000-0000-000000000404', 'ATTACKS',    '2025-08-17T14:30:00Z'),
  ('22000000-0000-0000-0000-000000000404', 'e0000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000406', '11000000-0000-0000-0000-000000000405', 'ATTACKS',    '2025-08-19T10:00:00Z'),
  ('22000000-0000-0000-0000-000000000405', 'e0000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000405', '11000000-0000-0000-0000-000000000406', 'ATTACKS',    '2025-08-19T11:30:00Z'),

  ('22000000-0000-0000-0000-000000000501', 'e0000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000502', '11000000-0000-0000-0000-000000000501', 'DEPENDS_ON', '2025-09-01T08:00:25Z')
ON CONFLICT (edge_id) DO NOTHING;

-- Publications (inserted in chronological order so trg_hash_chain anchors verdict_digest)
INSERT INTO publications (pub_id, paper_id, doi_string, published_at, prev_block_hash, verdict_digest, verdict_summary, record_hash) VALUES
  ('cc000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', '10.1145/3626789.3627001', '2025-09-15T00:00:00Z',
   'GENESIS', '0e73034050d98aa270fccf11dac555f8be7f20f76544e234fb42bbd753112dbd',
   '{"verdict":"ACCEPTED","core_in":2,"core_out":0,"core_undecided":0,"total_claims_in":3,"total_claims_out":0,"total_claims_undecided":0,"narrowed_count":0,"attack_count":1,"cycle_count":0}'::jsonb,
   '87781bb66a431f7995116dd71598495f37864379fe84487ad33c344282afed32'),

  ('cc000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '10.1145/3626789.3627042', '2025-10-01T00:00:00Z',
   '87781bb66a431f7995116dd71598495f37864379fe84487ad33c344282afed32', 'ac2991e49c02b765eb9b51a0b49ce0cdc21cf3fbaae4540b79a5b7f1a4a1c135',
   '{"verdict":"ACCEPTED_QUALIFIED","core_in":2,"core_out":0,"core_undecided":0,"total_claims_in":3,"total_claims_out":1,"total_claims_undecided":0,"narrowed_count":1,"attack_count":2,"cycle_count":0}'::jsonb,
   '4d8cd20ff23710e8f63d36183d64b6803fb2216c6030070c4b0ce13121f485d8')
ON CONFLICT (pub_id) DO NOTHING;

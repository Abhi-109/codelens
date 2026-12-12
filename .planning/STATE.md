---
gsd_state_version: "1.0"
current_phase: "12"
status: in_progress
stopped_at: Phase 12 complete (compare browser checks, docs and drift check).
last_updated: "2026-12-12T00:00:00.000Z"
last_activity: 2026-12-12
last_activity_desc: Phase 12 complete
state_head: f86c79e145f030458326c6f27060846bc7da1199
progress:
  total_phases: 3
  completed_phases: 3
  total_plans: 3
  completed_plans: 3
  percent: 100
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-10-26)

**Core value:** Every pixel must be backed by the recorded trace. AI may choose how to explain a run; it never decides what happened.
**Current focus:** Planner milestone complete; Data Structures Lab expansion shipped

## Current Position

Phase: 12 — IN PROGRESS
Plan: 8 of 8
Status: Phase 12 complete — permanent compare browser checks, docs and drift check
Last activity: 2026-12-12 — Phase 12 complete

Progress: [██████████] 100%

## Accumulated Context

### Decisions

- Phase 7A: reuse the AST program profile and recognition layer; no second Python parser.
- Phase 7A: evidence strength is observed / structural / derived / hypothesis, never an arbitrary score.
- Phase 7A: the plan carries no trace and no cursor; the execution session stays the only runtime truth.
- Phase 7A: automatic selection applies only until the learner picks a canvas; a manual pick is never overwritten.
- Phase 7A: AI is optional and only reachable through a same-origin endpoint; no key in the browser.
- Phase 7B: the credential lives only in server env; `api/plan.js` is the only path to the provider.
- Phase 7B: the server returns a selection, not a plan; the browser re-validates with its own evidence.
- Phase 7B: the route reuses `plan.js` / `renderers.js` / `aiPlanner.js`; no second schema or planner.
- Phase 7B: a deterministic fallback is never overridden by a model; the request is skipped instead.
- Phase 7B: planner quality is a 122-case expectation table with a failing gate, not a claim.
- Phase 10: every data-structure step is an independent snapshot; Back and seeking draw a past frame directly, so no inverse operation can drift.
- Phase 10: `bucketIndex()` is the only raw-hash-to-index conversion, so a drawn calculation cannot disagree with the mutation.
- Phase 10: open addressing refuses an insert when the probe sequence repeats before covering the table; double hashing requires a prime capacity for full coverage.
- Phase 10: a dataset may name the strategy it needs (tombstones only exist under open addressing), and a preset is the only way a lesson seeds the lab.
- Phase 10: Robin Hood, cuckoo, incremental rehash, universal hashing and a real heap stay deferred and are named on the page.
- Phase 12: one tree engine (`tree.js`) for BST, AVL and Splay; ids come from a counter in state and survive rotations.
- Phase 12: the shared layout reproduces the old BST coordinates exactly and a regression test pins them by value, so the BST switched to it with no visual drift.
- Phase 12: every AVL frame carries the engine's `detail` (phase, case, roles, rotation, height, balance, before); the view only renders it.
- Phase 12: an AVL insertion stops after one rotation event (single or double), and a double rotation is two before/after pairs.
- Phase 12: browser checks read the splay screen-reader summary from `.ds-view .ds-sr`, not the page heading, and they seek within the run that recorded a frame before asserting on it.
- Phase 12: compare mode builds both trees from a dataset with the real engines and labels every fact as measured; it is not a synchronised second playhead.
- Phase 12: the compare prediction is scored only against the measured heights, and its spoken summary is one sentence over a persistent live region; the drawings stay aria-hidden.
- Phase 12: compare mode is covered by permanent browser checks on both pages, including the no-guess-before-drawing rule, the exact live sentence and the 390 px stack.
- Phase 12: `docs/roadmap.md` records the tree lab as an unnumbered section named by content, because the roadmap already uses "Phase 12" for the workspace redesign and the deferred cuckoo-hashing phase; the lab brief's number is noted in the heading.

### Pending Todos

None.

### Blockers/Concerns

- Live model behaviour is unverified: no provider credential and no deployed route in this
  environment. The path is implemented and mock-tested; deployment steps are documented.

## Deferred Items

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| AI | Live provider verification against a real model | Deferred | Phase 7B | v7.0 |
| Planner | Timeline as an automatic primary view | Deferred | Phase 7A | v7.0 |
| Planner | AI-supplied explanation prose as a UI surface | Deferred | Phase 7A | v7.0 |
| Data structures | Robin Hood and cuckoo hashing, incremental rehashing, universal hashing | Deferred | Phase 10 | v7.0 |
| Data structures | A real binary heap for the priority queue (this is a stable sorted-array model) | Deferred | Phase 10 | v7.0 |

## Session Continuity

Last session: 2026-12-12
Stopped at: Phase 12 complete; all gates green (browser 341/341), work committed and pushed. Next phase not started, per the one-phase rule.
Resume file: None

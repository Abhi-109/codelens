# Visualizer teaching audit (Task 0)

**Date:** 2026-12-13 · **Status:** baseline measured, nothing fixed yet
**Companion script:** `tools/browser-check/teaching-audit.mjs` (audit only; `npm run
check:browser` is untouched)
**Screenshots:** 44 PNGs + `manifest.json` in the OS temp directory
`codelens-teaching-audit/` (regenerate with `node tools/browser-check/teaching-audit.mjs`)

## Method

Four teaching programs were added to `src/examples.js` — `run-length` (A),
`flood-fill` (B), `group-anagrams` (C), `palindrome` (D) — each with a title and a
one-line description (data only; no picker UI changed).

The capture script runs each program in the real app through the same path a learner
takes (`/visualizer/python?example=<id>` → Run), then seeks five cursor positions per
program: **first** step, a **loop/recursion** iteration, the **key** moment, the final
**print**, and the **last** step. Step indices were chosen from real
`tracer.run_trace` dumps of the exact example sources, and the script asserts the
step slider's maximum equals the trace length − 1 before capturing. All four
assertions passed: run-length **41**, flood-fill **425**, group-anagrams **35**,
palindrome **28** steps.

Captured per program: 5 steps × dark theme, 5 steps × light theme, and one 390 px
shot at the key moment — **44 screenshots total, zero console errors**. Every PNG
was opened and scored; nothing was scored from the code or the manifest alone.

## Scoring rubric (0 / 2 per criterion, harsh)

| # | Criterion | 2 | 1 | 0 |
|---|---|---|---|---|
| 1 | What changed | the step's change is visible in the stage | visible only in the code-line arrow or header text, or contradicted by the stage | nothing visible |
| 2 | Why | one plain sentence that adds meaning beyond the code line | sentence exists but only restates the line, or sits below the fold | no sentence |
| 3 | Line ↔ object | the current line and the changing object share a marker/connector | both visible but unlinked | missing one side, or linked to the wrong line |
| 4 | Picture looks like the data | faithful shapes, labels and values | faithful but missing the active pointer, or clipped | no picture |
| 5 | Moments distinct | this moment has its own colour + chip/icon, different from other moments | some distinction (colour text only, or treatment below the fold) | generic or misleading label |
| 6 | Calm / one hero | one clear hero stage, calm | dense, clipped or scattered | competing views |

## Scores — desktop, dark theme (20 steps, 120 slots, max 240)

| Program | Step | 1 | 2 | 3 | 4 | 5 | 6 | Total /30 |
|---|---|---|---|---|---|---|---|---|
| run-length | first (1) | 1 | 0 | 0 | 0 | 0 | 1 | **2** |
| run-length | loop (11) | 1 | 0 | 1 | 1 | 0 | 2 | **5** |
| run-length | key (15) | 1 | 0 | 1 | 1 | 0 | 2 | **5** |
| run-length | print (38) | 2 | 2 | 1 | 2 | 2 | 2 | **11** |
| run-length | last (40) | 2 | 2 | 1 | 2 | 2 | 2 | **11** |
| flood-fill | first (1) | 1 | 0 | 0 | 0 | 0 | 1 | **2** |
| flood-fill | loop (16) | 1 | 0 | 1 | 1 | 0 | 1 | **4** |
| flood-fill | key (83) | 1 | 1 | 1 | 1 | 1 | 1 | **6** |
| flood-fill | return (85) | 2 | 1 | 1 | 1 | 2 | 1 | **8** |
| flood-fill | last (424) | 2 | 1 | 1 | 1 | 1 | 1 | **7** |
| group-anagrams | first (1) | 1 | 0 | 0 | 0 | 0 | 1 | **2** |
| group-anagrams | loop (9) | 2 | 2 | 0 | 2 | 2 | 1 | **9** |
| group-anagrams | key (13) | 1 | 0 | 1 | 2 | 0 | 1 | **5** |
| group-anagrams | print (32) | 1 | 1 | 1 | 2 | 1 | 1 | **7** |
| group-anagrams | last (34) | 2 | 1 | 1 | 2 | 1 | 1 | **8** |
| palindrome | first (1) | 1 | 0 | 0 | 0 | 0 | 1 | **2** |
| palindrome | loop (9) | 1 | 0 | 1 | 1 | 0 | 2 | **5** |
| palindrome | key (23) | 1 | 1 | 1 | 1 | 1 | 2 | **7** |
| palindrome | print (25) | 2 | 2 | 1 | 2 | 2 | 2 | **11** |
| palindrome | last (27) | 2 | 2 | 1 | 2 | 2 | 2 | **11** |

**Per program:** run-length 34, flood-fill 27, group-anagrams 31, palindrome 36
(of 60 each). **Total 128 / 240 — average 1.07 per criterion.**

| Criterion | Average (0–2) | Captures below 2 (of 40, both themes) |
|---|---|---|
| 1 What changed | 1.40 | 24 |
| 2 Why | 0.80 | 30 |
| 3 Line ↔ object | **0.75** | **40 (all)** |
| 4 Picture = data | 1.20 | 24 |
| 5 Moments distinct | 0.85 | 28 |
| 6 Calm / one hero | 1.40 | 24 |

**Light theme:** all 20 light shots were re-scored individually and received the
**same scores** — content is identical, the palette stays legible in both themes,
and chips/borders (gold compare, green RETURNING, OUTPUT/INSERT pills) survive the
theme switch. No palette-driven score delta was found.

**390 px (4 shots):** layout stacks code above the animation with no visible
horizontal overflow; content scores match their desktop counterparts
(run-length key 1 0 1 1 0 2 · flood-fill key 1 1 1 1 1 1 · group-anagrams key
1 0 1 2 0 1 · palindrome key 1 1 1 1 1 2). Notes: data rows sit flush against the
right edge with no gutter; flood-fill shows only 4 of the 7 stack frames without
scrolling; a long code line truncates its `→ value` arrow at the panel edge.

## Top 8 problems, ranked by captured steps hurt

Counts are of the 40 desktop captures (20 steps × 2 themes); categories overlap.

1. **The current line and the changing object are never visually linked — 40/40
   (criterion 3 average 0.75, never a 2).** The line is highlighted and the object
   is on screen, but nothing marks one from the other: no shared marker, no
   connector, no outline. One case is worse than missing — group-anagrams step 9
   reads `line 3 append [0] "eat"` while line 3 is the `for` statement; line 7 did
   the append, so the link points at the wrong line.
   *Responsible: `src/visualizer/motion/view.js` (which fact the head pairs with
   the line), `choreography.js` + `motion.css` (marker/connector).*
2. **Most steps have no plain "why" sentence — 30/40 (criterion 2 average 0.80).**
   18/40 captures have no sentence at all (every first step, both loop/key steps
   of run-length, flood-fill's first two, group-anagrams first/key, palindrome
   first/loop). The 12 that have one either restates the code (`4 is at least 4.`,
   `The call hands back None.`) or sits below the fold. The five good ones
   (`The value "eat" enters at index 0.`, the OUTPUT and RETURN sentences) show the
   target is reachable.
   *Responsible: `src/visualizer/motion/view.js` (`operationFeedback` /
   `explanation`); Task 2's narration layer replaces this.*
3. **Moments are not distinct — 28/40 (criterion 5 average 0.85).** A compare
   that ends the loop looks exactly like any other gold compare; assignment and
   loop-advance steps have no treatment at all; the bare `step` label
   (palindrome 9) names nothing; the finish moment degrades to a header line when
   its chip is below the fold. Insert/return/output are the only moments with a
   chip of their own, and they score 2 only when visible.
   *Responsible: `src/visualizer/motion/motion.css` event classes,
   `choreography.js`.*
4. **No active pointer on any data picture — 24/40 (criterion 4 average 1.20).**
   `i`, `left`/`right`, the current word and the current grid cell are never
   marked on the drawing, so the picture is faithful but inert: a learner cannot
   see *which* character the comparison reads or *which* cell is about to change.
   On all four first steps (8 captures) there is no picture at all.
   *Responsible: `src/planner/renderers.js` + `src/visualizer/motion/plan.js`
   (active index/pointer facts); Task 3.*
5. **The step's change is invisible in the stage — 24/40 (criterion 1 average
   1.40).** The stage header says `no data change` while the highlighted code line
   shows `count += 1 → 3` or `out += … → "a3"`; the frame and the tiles still hold
   the old value. Three sources tell three different stories about the same step.
   *Responsible: `src/visualizer/motion/view.js` (pre-execution line events) —
   needs a pending-change presentation, Task 4.*
6. **The event head says nothing or contradicts the screen — 18/40.** Eight
   steps per theme show `no data change` as the headline (including every program's
   first step, where the card fills an empty stage), and palindrome step 9 shows
   the meaningless label `step`.
   *Responsible: `src/visualizer/motion/view.js` step head.*
7. **Dense stages push the evidence below the fold — 10/40.** flood-fill 83/85/424
   lose the grid and the explanation behind seven full-width stack cards;
   group-anagrams 32/34 lose the OUTPUT panel and its sentence. The facts exist —
   the layout hides them.
   *Responsible: `MotionStage.jsx` section order + `motion.css`.*
8. **Deep recursion is seven repeated cards with no depth ladder — 10/40 (all
   flood-fill captures score 1 on calm).** At the boundary step (83) the picture
   is a wall of near-identical `fill` cards; `depth 6` is a small label, the grid
   is off-screen exactly when the base case matters, and nothing distinguishes the
   newest frame from the waiting ones beyond the border colour.
   *Responsible: `src/visualizer/motion/plan.js` frame layout + `motion.css`
   `.motion-frame`.*

## What already works (keep it)

- Indexed character tiles for strings, list boxes with indices, the dict drawer
  (`groups` → `"aet" → ["eat"]`), the 2D grid's row/column labels, call-stack
  frames with args and `called at line N` — the shapes are right.
- The five good sentences, the gold compare head, the green `RETURNING` frame with
  `returns None`, the OUTPUT/INSERT/RETURN chips, the `Completed` badge.
- Both themes are legible and identical in content; the 390 px stack fits.

## Out of scope for this document

No behaviour was changed in Task 0. Fixes land in Tasks 1–5 and are re-measured
against these exact steps in Task 5.

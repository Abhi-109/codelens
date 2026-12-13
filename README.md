<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
    <img src="docs/assets/hero-light.svg" alt="CodeLens — watch your code run, one step at a time. A bubble sort animates beside the Python that produced it." width="100%">
  </picture>
</p>

<p align="center">
  <b>Watch your code run, one step at a time.</b><br>
  Python runs in your browser. Every value, comparison, swap, call and return is
  replayed from the engine's own trace — nothing on screen is invented.
</p>

<p align="center">
  <a href="#tests"><img src="docs/assets/badges/tests.svg" alt="136 Python and 1043 JavaScript tests" height="24"></a>
  <a href="#how-it-works"><img src="docs/assets/badges/trace.svg" alt="Trace format 3, language-neutral" height="24"></a>
  <a href="#quick-start"><img src="docs/assets/badges/python.svg" alt="Python runs in the browser" height="24"></a>
  <a href="#built-with"><img src="docs/assets/badges/stack.svg" alt="React 19 and Vite 8" height="24"></a>
  <span title="No account, no server"><img src="docs/assets/badges/privacy.svg" alt="No account and no server" height="24"></span>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#tour">Tour</a> ·
  <a href="#tests">Tests</a> ·
  <a href="#project-structure">Project structure</a> ·
  <a href="#docs">Docs</a>
</p>

---

CodeLens is a free, in-browser code visualizer and programming tutor for people
learning to program. Write or pick a program, press **Run**, and watch it replay
step by step: variables as boxes, lists as numbered slots, function calls as
stacked cards, the code pathway as a flowchart, and one plain-English sentence
for every step.

It is built for a **complete beginner** — a school student or first-year college
student with no coding background. Every step gets a short sentence in everyday
words, so the tool reads like a patient teacher rather than a developer console.

Python is the only runnable language today. The trace contract is
language-neutral, so a second language can arrive without a UI rewrite — but
none is advertised until it can actually run and record.

## See it

<p align="center">
  <img src="docs/assets/demo.svg" alt="The CodeLens Focus view replaying a bubble sort: the highlighted line moves from a comparison to a swap, two values trade places, the recorded sentence changes, and the step counter advances." width="100%">
</p>

<p align="center"><i>The Focus surface, replaying a real bubble sort. The two values
swap, the next line moves, and the sentence comes from the recording.</i></p>

## Why it exists

Code runs invisibly. A beginner types a line, gets an answer (or an error), and has
no idea what happened in between. Existing visualization tools are either paid, or
written in developer jargon, or both.

CodeLens fixes both halves of that:

- **Free and in-browser.** Python runs locally in the browser via
  [Pyodide](https://pyodide.org) inside a Web Worker. No account, no server, no
  code leaves the machine.
- **Plain English.** Every execution step becomes a sentence a non-coder can
  follow. It says "box that holds a value", not "binding". Explanations are pure
  functions over the trace, never AI, so they cannot contradict what the code did.

## Tour

### Focus first, Studio when you want depth

The visualizer opens as **Focus**: one code editor and one animation stage with a
single transport. Nothing competes with the program.

One toggle — **Studio**, or `Ctrl/Cmd + .` — opens the full workspace with every
canvas, the inspector, the run map and the developer detail. Both surfaces are the
same run: the step, playback and speed carry across untouched. Nothing was removed
to make Focus; the older workspace is still there.

### One step, every panel

The highlighted line, graph nodes, variables, changes, call stack and explanation
all read a single tested step view. They cannot disagree about the same step, and
stepping backwards rebuilds exactly the step you land on.

<details>
<summary><b>What the step view gives each panel</b></summary>

- **Variables with history** — the state *before* the line runs, plus a preview of
  what it will change ("After this line: `x` will be 3"). Click a name to follow its
  whole history; two names pointing at one list get a "two names for one list" note.
- **Object diagrams** — lists as numbered slots, dicts as drawers, class instances
  as labeled cards. A truncated container says "… 27 more"; a value the snapshot
  does not show says so instead of guessing.
- **Changes** — every value the program changed, newest first, each with a jump
  back to the step that changed it.
- **Function calls** — arguments and the calling line for every frame; click a call
  to inspect its locals without moving the cursor. A finished call shows what it
  returned and where.
- **Code panel** — long lines wrap, the next line wears a `▶`, the line that just
  ran keeps a faint mark, and the highlighted line shows its result inline
  (`x = 5` → `10`). Programs that call `input()` take values one per line.

</details>

### Six canvases, one run

Every canvas is a window onto the *same* execution: switching carries the step, the
playing state and the speed through untouched.

| Canvas | What it draws |
|---|---|
| **Adaptive** | Picks the most useful drawing for the program, with a one-line reason, then lets you override it. |
| **Motion** | The animation-first stage: value chips, list cells that move, bars, strings as character cells, call frames and the console. |
| **Call tree** | Every call the program made, nested under the call that made it, with real arguments and returned values. Large runs open capped at 200 frames behind a counted **Show all calls**. |
| **Control flow** | The textbook flowchart, laid out deterministically with no graph library. The path this run took is lit; a Yes/No only ever shows the branch actually taken. |
| **Combined** | The call tree beside the stack or the variables you most often reach for — the inspector's own panels, so the two sides cannot disagree. |
| **Timeline** | One virtualised row per real trace step: line, event, code, variables, output. **Compare steps** diffs two endpoints without moving playback. |

Fit, zoom, pan, follow and a "How to read this" legend behave the same on every
canvas, on a laptop and a phone, and honour reduced motion. From the keyboard, arrow
keys pan, `+`/`-` zoom, `0` resets, `F` fits, and Space plays.

<details>
<summary><b>Teaching, keyboard and accessibility details</b></summary>

- **Beginner / Advanced / Textbook** changes how much of the trace is exposed.
  Textbook opens the control-flow canvas; after that, any canvas is allowed.
- **Inspector in five sections** — this step, variables, execution flow, calls and
  returns, output. Trace internals sit behind a disclosure that Advanced opens.
- **Plain-English explanations** split into *Just happened*, *About to happen* and
  *Why this line runs now*. Jargon is explained at first use; a glossary collects
  the terms.
- **A real site around it** — a 3D landing page whose hero tilts under the pointer
  and replays a real trace, a language picker that is honest about what runs, plus
  docs, learn and about pages behind one shared shell with light and dark themes.
- **The data-structure lab** — an authored, clearly-labeled model (not a Python
  trace) for arrays, linked lists, stacks, queues, BSTs, AVL and splay trees,
  graphs and a hash table with four hash functions and four collision strategies.

</details>

## How it works

<p align="center">
  <img src="docs/assets/pipeline.svg" alt="The pipeline: Python code, the Pyodide worker running tracer.py, the trace JSON, the diff and plan, then the animation stage." width="100%">
</p>

```
editor -> run controller -> worker tracer -> trace -> state at step i -> diff(i-1, i)
       -> actions -> scene (layout) -> renderer
playback controller owns the single `currentStep`
```

- **The tracer is the single source of truth.** `tracer-poc/tracer.py` records every
  step as JSON in a documented, versioned, language-neutral contract
  ([docs/trace-format.md](docs/trace-format.md), format 3).
- **The renderer never runs Python and never invents events.** It draws what the
  trace says. If movement is not proven, it emits a highlight instead of a move.
- **Reversible by construction.** Applying a step's actions to snapshot A yields B;
  applying them reversed yields A. This is a property test over the whole corpus.
- **Runs are bounded and honest.** A trace is complete, truncated (with the reason)
  or failed — never presented as complete when it is not. Results from an older
  session are ignored.

The static profile is read-only too: `tracer-poc/analyze.py` inspects the AST and
never executes source. It feeds the recognition engine, which chooses a canvas from
evidence rules and confidence — not from a program's name.

## Quick start

Requires **Node.js 20+** and **Python 3** (the tracer tests use the standard library
only — no pip installs).

```bash
npm install     # install dependencies
npm run dev     # start the dev server at http://localhost:5173
```

Open the printed URL, pick an example (or paste your own code), and press **Run**.
The first run takes a few seconds while Python loads into the browser; after that it
is cached.

### Built with

React 19 · Vite 8 · Pyodide · plain SVG, CSS transforms and the Web Animations API.
The visualizer has no graph library, no animation library and no charting library;
layout and motion are pure functions with tests.

## Tests

Four checks must pass on every commit (`AGENTS.md`):

```bash
npm run test:tracer   # 136 Python tests
npm run test:js       # 1043 JS tests
npm run lint          # oxlint
npm run build         # production build
```

The Python suite covers the tracer and its comparison events, the flowchart model,
the static program profile and the corpus. The JS suite covers the step view and
every panel built on it, the action vocabulary and its reversible diff, the motion
plan and renderer mapping, the call tree and control-flow layout, the adapter
registry and scenes, the planner's evidence rules, the timeline and comparison
helpers, the data-structure model and hash table, the design tokens' contrast, and
the lesson and documentation content.

The **68-program corpus** across **34 categories** of Python is the breadth behind
those numbers: each program is traced for real and checked from both sides —
`test_corpus.py` against the claims it makes, and
`src/tracer/corpus.test.mjs` through the UI's own functions.
[docs/supported-python.md](docs/supported-python.md) is kept in sync by the same
tests, so it cannot promise what the tracer does not do.

<details>
<summary><b>Opt-in checks (need a real Pyodide download or Chrome)</b></summary>

```bash
npm run test:pyodide  # sanity-check the Web Worker against real Pyodide
npm run check:explain # verify every example's trace explains cleanly
npm run check:planner # score the planner against the 122-case quality corpus
npm run check:browser # drive the real app in headless Chrome (no npm dependency)
```

`check:planner` replays every recorded program through the real concept detector,
recognizer and planner, and compares the chosen canvas with a hand-written
expectation table. It fails if a case is missing, a plan is unregistered or
unsupported, a plan claims an algorithm its evidence does not prove, or the planner
stops being deterministic.

`check:browser` starts its own dev server and headless Chrome, then drives the real
Focus surface: the editor, `input()` values, Run and the transport. It checks
consecutive swaps, an interrupted swap at 1× and 4×, mid-move Back and slider seeks,
a burst of steps, persistent settled positions, both themes, reduced motion, short
and long arrays, the data-structure lab, the planner and AI boundaries, and release
regressions. It is the only test that can exercise the effect ordering in
`MotionStage.jsx`, so it is the regression test for the interruption fix. Set
`CHROME_PATH` if Chrome or Edge is not in a standard location.

</details>

## Project structure

```
codelens/
├── docs/                     contracts and design notes (see Docs below)
├── src/
│   ├── App.jsx, main.jsx     the visualizer orchestrator and the app entry
│   ├── tracer/               worker client, step view, explain, flow, values,
│   │                         scene contract, adapters, corpus fixtures
│   ├── animation/            action vocabulary, reversible diff, safe index
│   │                         evaluator, statement shapes
│   ├── visualizer/           Focus + Studio, inspector, playback, timeline,
│   │   ├── focus/            the default one-editor, one-stage surface
│   │   ├── motion/           plan -> drawable nodes, MotionStage, choreography
│   │   └── session/          run, cursor, playback and selected call
│   ├── flowchart/            call tree, layered layout, control flow, viewport
│   ├── planner/              concepts, renderer registry, plan, AI boundary
│   ├── datastructures/       the authored lab: model, BST/AVL/splay, hash table
│   ├── editor/               the forgiving Python tokenizer
│   ├── pages/                home, get started, learn, docs, about
│   ├── shell/, brand/, styles/   the site shell, the mark and design tokens
│   └── examples.js           built-in programs with stable ids for lesson links
├── tracer-poc/               tracer.py (the tracer), analyze.py, corpus.py,
│                             golden recordings and Python tests
├── scripts/                  opt-in checks and fixture recording
└── tools/browser-check/      the zero-dependency CDP harness
```

Tests live beside what they cover (`*.test.mjs` next to the `.js`), and
`npm run test:js` lists them explicitly.

## Docs

| Doc | What it covers |
|---|---|
| [scope.md](docs/scope.md) | Product scope, audience and principles |
| [trace-format.md](docs/trace-format.md) | The trace JSON contract the UI consumes |
| [supported-python.md](docs/supported-python.md) | What the tracer really supports, by construct |
| [animation-spec.md](docs/animation-spec.md) | The visualizer rebuild's source of truth |
| [animation.md](docs/animation.md) | The action vocabulary and diff rules |
| [animation-progress.md](docs/animation-progress.md) | Phase status, decisions and open questions |
| [flowchart-format.md](docs/flowchart-format.md) | The textbook flowchart's node and edge contract |
| [run-story.md](docs/run-story.md) | The map of a whole run: parts, rounds and honesty rules |
| [program-profile.md](docs/program-profile.md) | The static AST profile contract |
| [recognition.md](docs/recognition.md) | Evidence rules and confidence for recognition |
| [visualization-adapters.md](docs/visualization-adapters.md) | Adapter contract, scene schema and validation |
| [visualization-planner.md](docs/visualization-planner.md) | Concepts, renderer registry, plan schema, AI boundary |
| [data-structures-lab.md](docs/data-structures-lab.md) | The authored lab and its deliberate limits |
| [brand.md](docs/brand.md) | The CodeLens mark, palette and asset usage |
| [roadmap.md](docs/roadmap.md) | What is built and what comes next |

## Status

Working end to end, and teaching. Focus is the default surface; Studio keeps six
canvases — Adaptive, Motion, call tree, control flow, combined and timeline — with a
five-section inspector and plain-English explanations for every kind of step.

The tracer runs the bundled examples plus the 68-program corpus across 34
categories of Python. Runs with very large call trees open capped at 200 visible
frames. Both graph canvases support keyboard pan/zoom/fit, and control flow adds
roving function tabs. The playground sits inside a real site with a remembered
light/dark theme and reduced-motion support.

See [docs/roadmap.md](docs/roadmap.md) for the next steps — including the examples
gallery, reference arrows, a recursion tree view and shareable links. The
longer-term vision is in [docs/scope.md](docs/scope.md).

## Privacy

Code runs in your own browser. There is no server-side execution, no account, and
no analytics. A trace hook is not a sandbox, and CodeLens does not claim it is; the
execution model and limits are documented in
[docs/animation-spec.md](docs/animation-spec.md).

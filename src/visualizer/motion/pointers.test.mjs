// The index-pointer facts: which cell the step's line reads or writes, and
// where each standing index variable points. Built only from source syntax
// and recorded frame values; anything unprovable produces nothing.
//
//   node --test src/visualizer/motion/pointers.test.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";

import { pointerTargets } from "./pointers.js";
import { planMotion } from "./plan.js";
import { motionView } from "./view.js";

const read = (path) =>
  JSON.parse(gunzipSync(readFileSync(new URL(path, import.meta.url))).toString());

const CORPUS = read("../../tracer/__fixtures__/corpus.json.gz");
const RECOGNITION = read("../../tracer/__fixtures__/recognition.json.gz");

const eventsOf = (trace) => (Array.isArray(trace) ? trace : Object.values(trace));

function program(name) {
  const entry = CORPUS[name] ?? RECOGNITION.programs[name];
  assert.ok(entry, `${name} is in a fixture`);
  return { name, source: entry.source, trace: eventsOf(entry.trace), result: entry.result ?? null };
}

function planAt(p, index) {
  return planMotion(p.trace, index, {
    source: p.source,
    previousIndex: index === 0 ? null : index - 1,
  });
}

// --- recorded state, hand-built to match docs/trace-format.md --------------

const int = (value) => ({ type: "int", value });
const str = (value) => ({ type: "str", value });
const ref = (id) => ({ type: "ref", id });
const frame = (variables, { id = 1 } = {}) => ({
  frame_id: id,
  function: "<module>",
  call_line: null,
  line: 1,
  variables,
});

/** Facts as sorted `target=label` strings, for exact comparisons. */
const plain = (facts) =>
  facts
    .map(
      (fact) =>
        (fact.kind === "cell"
          ? `cell:${fact.objectId}:${fact.index}`
          : `text:${fact.frameId}:${fact.name}:${fact.index}`) + `=${fact.label}`,
    )
    .sort();

// --- the tests --------------------------------------------------------------

test("the step's line points at every subscript it resolves", () => {
  const source =
    "numbers = [4, 2, 5]\nfor j in range(2):\n    if numbers[j] > numbers[j + 1]:\n        print(j)\n";
  const facts = pointerTargets({
    source,
    line: 3,
    frames: [frame({ numbers: ref("o1"), j: int(1) })],
    heap: { o1: { type: "list", items: [int(4), int(2), int(5)] } },
  });
  assert.deepEqual(plain(facts), ["cell:o1:1=j", "cell:o1:2=j + 1"]);
});

test("a nested subscript points at each link, looking outward for names", () => {
  const source = "grid = [[1, 0]]\ndef fill(r, c):\n    grid[r][c] = 2\n";
  const facts = pointerTargets({
    source,
    line: 3,
    frames: [frame({ grid: ref("g") }, { id: 1 }), frame({ r: int(0), c: int(1) }, { id: 2 })],
    heap: {
      g: { type: "list", items: [ref("row")] },
      row: { type: "list", items: [int(1), int(0)] },
    },
  });
  // `grid` lives in the module frame while `r` and `c` are locals: the walk
  // reads the stack outward, the way Python resolves the names.
  assert.deepEqual(plain(facts), ["cell:g:0=r", "cell:row:1=c"]);
});

test("a subscript on a recorded string points at its character card", () => {
  const source = 'text = "aa"\nout = text[i - 1]\n';
  const facts = pointerTargets({
    source,
    line: 2,
    frames: [frame({ text: str("aa"), i: int(1) })],
    heap: {},
  });
  assert.deepEqual(plain(facts), ["text:1:text:0=i - 1"]);
});

test("an index variable keeps its pointer on a line that never mentions it", () => {
  const source = 'text = "aa"\nif text[i]:\n    count += 1\n';
  const facts = pointerTargets({
    source,
    line: 3,
    frames: [frame({ text: str("aa"), i: int(1) })],
    heap: {},
  });
  assert.deepEqual(plain(facts), ["text:1:text:1=i"]);
});

test("a standing pointer is only ever a bare variable name", () => {
  const source = 'text = "aa"\nout = text[i - 1]\nprint(out)\n';
  const facts = pointerTargets({
    source,
    line: 3,
    frames: [frame({ text: str("aa"), i: int(1) })],
    heap: {},
  });
  assert.deepEqual(facts, [], "no line evidence, and `i - 1` is not a bare name");
});

test("nothing unprovable becomes a pointer", () => {
  const list = { type: "list", items: [int(1)] };
  const dict = { type: "dict", entries: [{ key: "x", value: int(1) }] };
  const cases = [
    // Out of range for the container it names.
    { source: "a[i]\n", frames: [frame({ a: ref("o"), i: int(9) })], heap: { o: list } },
    // Outside the safe evaluator's grammar.
    { source: "a[len(i)]\n", frames: [frame({ a: ref("o"), i: int(0) })], heap: { o: list } },
    // A slice has no single cell.
    { source: "a[1:2]\n", frames: [frame({ a: ref("o") })], heap: { o: list } },
    // A string-literal key is not an integer index.
    { source: 'd["x"]\n', frames: [frame({ d: ref("o") })], heap: { o: dict } },
    // A dict's keys are not in the grammar, proven or not.
    { source: "d[k]\n", frames: [frame({ d: ref("o"), k: int(0) })], heap: { o: dict } },
    // The name is not recorded in any frame.
    { source: "a[i]\n", frames: [frame({ a: ref("o") })], heap: { o: list } },
  ];
  for (const input of cases) {
    const facts = pointerTargets({ source: "", line: 1, ...input });
    assert.deepEqual(facts, [], JSON.stringify(input.source));
  }
});

test("the same pointer from the line and the standing scan is one fact", () => {
  const source = "if numbers[j] == 0:\n    pass\n";
  const facts = pointerTargets({
    source,
    line: 1,
    frames: [frame({ numbers: ref("o"), j: int(1) })],
    heap: { o: { type: "list", items: [int(0), int(0)] } },
  });
  assert.deepEqual(plain(facts), ["cell:o:1=j"]);
});

test("no line or no recorded names means only what the stack proves", () => {
  const source = "a[i]\n";
  assert.deepEqual(pointerTargets({ source }), [], "the defaults are empty");
  const heap = { o: { type: "list", items: [int(1)] } };
  assert.deepEqual(
    pointerTargets({ source, line: null, frames: [frame({ a: ref("o") })], heap }),
    [],
    "without `i` recorded there is nothing to point with",
  );
  assert.deepEqual(
    plain(pointerTargets({ source, line: null, frames: [frame({ a: ref("o"), i: int(0) })], heap })),
    ["cell:o:0=i"],
    "a null line still scans the standing names",
  );
});

test("a plan carries its pointers as the stage's own slot keys", () => {
  const p = program("bubble-sort");
  const compareIndex = p.trace.findIndex((event) => event?.event === "compare");
  assert.ok(compareIndex > 0, "the fixture records a comparison");
  const plan = planAt(p, compareIndex);
  assert.ok(Array.isArray(plan.pointers), "the plan carries the facts");
  assert.ok(plan.pointers.length > 0, "the compared line points at its cells");
  for (const fact of plan.pointers) {
    assert.match(fact.key, /^(cell:|text:)/, fact.key);
    assert.equal(typeof fact.label, "string");
    assert.ok(fact.label.length > 0);
  }
  // The view maps the same facts onto the cells it draws.
  const view = motionView(plan, p);
  const marked = view.objects.flatMap((object) => object.slots).filter((slot) => slot.pointer);
  assert.ok(marked.length > 0, "the view marks at least the pointed cells");
  assert.ok(
    marked.some((slot) => slot.pointer.length > 0),
    "each mark carries its label",
  );
});

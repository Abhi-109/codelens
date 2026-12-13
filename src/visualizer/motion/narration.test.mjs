// The narration layer: every recorded step gets one plain sentence, built
// only from the trace and the source. Motion-proved steps keep their own
// wording; everything else falls through to the teaching layer the rest of
// the app already uses.
//
//   node --test src/visualizer/motion/narration.test.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";

import { explainStep } from "../../tracer/explain.js";
import { narrate } from "./narration.js";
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

const RUNS = ["bubble-sort", "list-mutation", "recursion", "function-print-return"];

// --- hand-built trace for a line that continues an earlier bracket ----------

function frame(variables, { fn = "<module>", id = 1, line = 1 } = {}) {
  return { frame_id: id, function: fn, call_line: null, line, variables };
}

function state(step, event, { variables = {}, heap = {}, line = 1 } = {}) {
  return {
    step,
    event,
    function: "<module>",
    frame_id: 1,
    line,
    return_value: null,
    exception: null,
    exit_kind: null,
    frames: [frame(variables, { line })],
    heap,
  };
}

// --- the tests --------------------------------------------------------------

test("the plan carries the source it was built from", () => {
  const p = program("bubble-sort");
  assert.equal(planAt(p, 1).source, p.source);
});

test("every recorded step of a run has a sentence", () => {
  for (const name of RUNS) {
    const p = program(name);
    for (let index = 0; index < p.trace.length; index += 1) {
      const plan = planAt(p, index);
      assert.ok(plan, `${name} step ${index} has a plan`);
      const sentence = narrate(plan, p);
      assert.ok(
        typeof sentence === "string" && sentence.trim().length > 0,
        `${name} step ${index}: ${JSON.stringify(sentence)}`,
      );
    }
  }
});

test("a step the motion proved keeps its own sentence", () => {
  let found = 0;
  for (const name of RUNS) {
    const p = program(name);
    for (let index = 0; index < p.trace.length; index += 1) {
      const view = motionView(planAt(p, index), p);
      if (!view?.feedback?.explanation) continue;
      found += 1;
      assert.equal(
        view.explanation,
        view.feedback.explanation,
        `${name} step ${index} keeps the motion sentence`,
      );
    }
  }
  assert.ok(found > 0, "the fixtures contain motion-proved steps");
});

test("a step without one falls back to the teaching layer", () => {
  let found = 0;
  for (const name of RUNS) {
    const p = program(name);
    for (let index = 0; index < p.trace.length; index += 1) {
      const plan = planAt(p, index);
      const view = motionView(plan, p);
      if (view?.feedback?.explanation) continue;
      found += 1;
      assert.equal(
        view.explanation,
        explainStep(p.trace, index, p.source).text,
        `${name} step ${index} quotes the teaching layer`,
      );
    }
  }
  assert.ok(found > 0, "the fixtures contain steps the motion cannot explain");
});

test("a continuation line names the line its expression starts on", () => {
  const source = 'label = "[("\ngrid = [\n    [1, 1],\n]\n';
  const trace = [state(0, "call", { line: 0 }), state(1, "line", { line: 3 })];
  const plan = planMotion(trace, 1, { source, previousIndex: 0 });

  assert.equal(plan.line, 3);
  assert.equal(
    narrate(plan, { trace }),
    "This line is part of the expression that starts on line 2.",
    "the bracket inside the string on line 1 opens nothing",
  );
});

test("no run, no sentence", () => {
  const p = program("bubble-sort");
  const plan = planAt(p, 1);
  assert.equal(narrate(plan, null), null);
  assert.equal(narrate(plan, {}), null);
  assert.equal(narrate(null, p), null);
  assert.equal(narrate(planAt(p, p.trace.length + 5), p), null);
});

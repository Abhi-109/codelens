// Unit tests for the stage mode (src/visualizer/stageMode.js).
//
//   node --test src/visualizer/stageMode.test.mjs
//
// The toggle picks what the Animation panel shows, never what the run is.
// These tests hold down the two rules that make it safe to click: an
// unusable value falls back to Visualize instead of blanking the panel,
// and the choice is remembered like the other presentation choices without
// ever answering for a canvas or a learning mode.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_STAGE_MODE,
  STAGE_MODE_BLURBS,
  STAGE_MODE_LABELS,
  STAGE_MODES,
  STAGE_MODE_STORAGE_KEY,
  isStageMode,
  loadStageMode,
  normalizeStageMode,
  saveStageMode,
} from "./stageMode.js";
import { LEARNING_MODES } from "./learningMode.js";
import { VIZ_MODES } from "./vizMode.js";

function storeWith(values = {}, { throws = false } = {}) {
  const data = { ...values };
  return {
    getItem: throws ? () => { throw new Error("blocked"); } : (k) => (k in data ? data[k] : null),
    setItem: throws ? () => { throw new Error("blocked"); } : (k, v) => { data[k] = v; },
    dump: () => ({ ...data }),
  };
}

test("the toggle offers Output and Visualize, each named plainly", () => {
  assert.deepEqual(
    STAGE_MODES,
    ["output", "visualize"],
    "Output comes first in the toggle; Visualize is the mode a session opens on",
  );
  assert.equal(DEFAULT_STAGE_MODE, "visualize");
  for (const id of STAGE_MODES) {
    assert.equal(isStageMode(id), true);
    assert.equal(typeof STAGE_MODE_LABELS[id], "string");
    assert.ok(STAGE_MODE_LABELS[id].length > 0);
    assert.ok(STAGE_MODE_LABELS[id].length <= 12, `${id} fits the pane head`);
    assert.ok(STAGE_MODE_BLURBS[id].length > 0);
  }
  assert.deepEqual(Object.keys(STAGE_MODE_LABELS).sort(), [...STAGE_MODES].sort());
  assert.equal(
    new Set(STAGE_MODES.map((id) => STAGE_MODE_LABELS[id])).size,
    STAGE_MODES.length,
    "every mode is distinguishable by its visible label",
  );
  assert.equal(isStageMode("motion"), false, "a canvas is not a stage mode");
  assert.equal(isStageMode("beginner"), false, "a learning mode is not a stage mode");
  assert.equal(isStageMode(null), false);
  assert.equal(isStageMode(undefined), false);
});

test("an unusable choice falls back to Visualize rather than blanking the panel", () => {
  assert.equal(normalizeStageMode("output"), "output");
  assert.equal(normalizeStageMode("visualize"), "visualize");
  assert.equal(normalizeStageMode("nonsense"), DEFAULT_STAGE_MODE);
  assert.equal(normalizeStageMode(""), DEFAULT_STAGE_MODE);
  assert.equal(normalizeStageMode(null), DEFAULT_STAGE_MODE);
  assert.equal(normalizeStageMode(undefined), DEFAULT_STAGE_MODE);
  assert.equal(normalizeStageMode({}), DEFAULT_STAGE_MODE);
});

test("the stage mode answers for nothing else in the workspace", () => {
  // Three independent choices: how much vocabulary, which drawing, and now
  // what the stage panel shows. None of them may answer for another.
  for (const mode of LEARNING_MODES) {
    assert.equal(isStageMode(mode), false, `${mode} is a learning mode`);
  }
  for (const viz of VIZ_MODES) {
    assert.equal(isStageMode(viz), false, `${viz} is a canvas`);
  }
  for (const id of STAGE_MODES) {
    assert.equal(LEARNING_MODES.includes(id), false, `${id} is not a learning mode`);
    assert.equal(VIZ_MODES.includes(id), false, `${id} is not a canvas`);
  }
});

test("the saved mode is restored, and an invalid one is not", () => {
  assert.equal(loadStageMode(storeWith({})), DEFAULT_STAGE_MODE);
  assert.equal(loadStageMode(storeWith({ [STAGE_MODE_STORAGE_KEY]: null })), DEFAULT_STAGE_MODE);
  assert.equal(loadStageMode(null), DEFAULT_STAGE_MODE);
  assert.equal(loadStageMode(storeWith({}, { throws: true })), DEFAULT_STAGE_MODE);
  assert.equal(loadStageMode({}), DEFAULT_STAGE_MODE);
  for (const id of STAGE_MODES) {
    assert.equal(loadStageMode(storeWith({ [STAGE_MODE_STORAGE_KEY]: id })), id);
  }
  for (const junk of ["nonsense", "", "OUTPUT", "exec"]) {
    assert.equal(loadStageMode(storeWith({ [STAGE_MODE_STORAGE_KEY]: junk })), DEFAULT_STAGE_MODE);
  }
});

test("saving the mode round-trips and refuses invalid ids", () => {
  const store = storeWith();
  assert.equal(saveStageMode("output", store), true);
  assert.equal(store.dump()[STAGE_MODE_STORAGE_KEY], "output");
  assert.equal(saveStageMode("visualize", store), true);
  assert.equal(store.dump()[STAGE_MODE_STORAGE_KEY], "visualize");
  assert.equal(saveStageMode("nonsense", store), false);
  assert.equal(saveStageMode(null, store), false);
  assert.equal(saveStageMode("output", null), false);
  const blocked = storeWith({}, { throws: true });
  assert.equal(saveStageMode("output", blocked), false, "a blocked store never throws");
  assert.equal(
    loadStageMode(blocked),
    DEFAULT_STAGE_MODE,
    "and a blocked store still opens on Visualize",
  );
});

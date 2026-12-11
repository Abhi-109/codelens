import test from 'node:test';
import assert from 'node:assert/strict';
import { AVL_PRESETS, insertFrames, loadFrames } from './avl.js';
import { checkInvariants, inorder } from './tree.js';
import { applyOperation, initialState, structureByType } from './model.js';

const valuesOf = (root) => inorder(root).map((node) => node.value);
const idsOf = (root) => inorder(root).map((node) => node.id);
const casesOf = (frames) => [
  ...new Set(frames.filter((entry) => entry.detail?.case).map((entry) => entry.detail.case)),
];

test('the AVL lab is registered with insert, delete and datasets', () => {
  const structure = structureByType('avl');
  assert.ok(structure, 'avl is in the registry');
  assert.equal(structure.name, 'AVL tree');
  assert.deepEqual(
    structure.operations.map((operation) => operation.id),
    ['insert', 'delete', 'load'],
  );
  assert.deepEqual(structure.start, { root: null, nextId: 1 });
  assert.deepEqual(initialState('avl'), { root: null, nextId: 1 });

  const load = structure.operations.find((operation) => operation.id === 'load');
  const preset = load.fields.find((field) => field.name === 'preset');
  assert.deepEqual(
    preset.options.map((option) => option.value).sort(),
    Object.keys(AVL_PRESETS).sort(),
  );
  assert.equal(preset.default, 'balanced');
  assert.ok(preset.options.some((option) => option.value === preset.default));
});

test('every dataset builds a valid AVL tree through real insertion stories', () => {
  for (const [key, preset] of Object.entries(AVL_PRESETS)) {
    const result = loadFrames(null, { preset: key });
    assert.ok(!result.error, result.error);
    assert.deepEqual(checkInvariants(result.state.root, { avl: true }), [], key);
    assert.deepEqual(valuesOf(result.state.root), [...preset.values].sort((a, b) => a - b));
    assert.equal(valuesOf(result.state.root).length, preset.values.length);
    assert.equal(result.state.nextId, preset.values.length + 1);
    const ids = idsOf(result.state.root);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(result.frames.length > preset.values.length, 'each insert records its steps');
    assert.deepEqual(result.frames.at(-1).state, result.state);

    const again = loadFrames(null, { preset: key });
    assert.deepEqual(again, result, `${key} is deterministic`);
  }
});

test('the datasets show the balance cases they promise', () => {
  const balanced = loadFrames(null, { preset: 'balanced' });
  assert.deepEqual(casesOf(balanced.frames), [], 'a balanced insertion order needs no rotation');
  assert.equal(balanced.state.root.height, 4);

  const sorted = loadFrames(null, { preset: 'sorted' });
  assert.ok(casesOf(sorted.frames).length >= 1);
  assert.ok(
    sorted.frames.some((entry) => entry.detail?.case === 'RR' || entry.detail?.case === 'LL'),
  );
  assert.ok(sorted.state.root.height <= 4, '10 sorted keys stay at height 4');

  const zigzag = loadFrames(null, { preset: 'zigzag' });
  const cases = casesOf(zigzag.frames);
  assert.ok(cases.includes('LR'), `zig-zag includes LR, saw ${cases}`);
  assert.ok(cases.includes('RL'), `zig-zag includes RL, saw ${cases}`);
});

test('loading a dataset replaces the tree instead of merging into it', () => {
  const existing = insertFrames({ root: null, nextId: 1 }, { value: 999 }).state;
  const result = applyOperation('avl', existing, 'load', { preset: 'balanced' });
  assert.ok(!result.error, result.error);
  assert.equal(valuesOf(result.state.root).includes(999), false);
  assert.equal(valuesOf(result.state.root).length, AVL_PRESETS.balanced.values.length);
});

test('the registered AVL operations run end to end', () => {
  const empty = initialState('avl');
  const inserted = applyOperation('avl', empty, 'insert', { value: 42 });
  assert.ok(!inserted.error, inserted.error);
  assert.equal(inserted.state.root.value, 42);
  assert.match(inserted.frames.at(-1).text, /as the root/);

  const deleted = applyOperation('avl', inserted.state, 'delete', { value: 42 });
  assert.ok(!deleted.error, deleted.error);
  assert.equal(deleted.state.root, null);
  assert.match(deleted.frames.at(-1).text, /tree is empty/);

  const refused = applyOperation('avl', empty, 'delete', { value: 42 });
  assert.match(refused.error, /tree is empty/);
});

test('an unknown dataset is refused and keeps the current tree', () => {
  const state = initialState('avl');
  const result = applyOperation('avl', state, 'load', { preset: 'nope' });
  assert.match(result.error, /Unknown AVL dataset: nope/);
  assert.equal(result.state, undefined);
  assert.equal(result.frames, undefined);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { SPLAY_PRESETS, loadFrames, splayFrames } from './splay.js';
import { STRUCTURES, applyOperation, initialState, structureByType } from './model.js';
import { checkInvariants, inorder } from './tree.js';

const valuesOf = (root) => inorder(root).map((node) => node.value);
const EXPECTED_ROOTS = { zig: 20, zigzag: 20, zigzig: 50, worked: 80 };

test('the Splay lab is registered with find, insert, delete and datasets', () => {
  const structure = structureByType('splay');
  assert.ok(structure, 'the structure exists');
  assert.equal(structure.name, 'Splay tree');
  assert.deepEqual(
    structure.operations.map((operation) => operation.id),
    ['insert', 'find', 'delete', 'load'],
  );
  assert.deepEqual(structure.start, { root: null, nextId: 1 });
  const load = structure.operations.find((operation) => operation.id === 'load');
  assert.deepEqual(
    load.fields[0].options.map((option) => option.value).sort(),
    Object.keys(SPLAY_PRESETS).sort(),
  );
  assert.ok(STRUCTURES.some((entry) => entry.type === 'splay'));
});

test('every dataset is built from real insertions and ends with its last key at the root', () => {
  for (const [key, preset] of Object.entries(SPLAY_PRESETS)) {
    const result = loadFrames({ root: null, nextId: 1 }, { preset: key });
    assert.ok(!result.error, `${key} loads`);
    assert.equal(valuesOf(result.state.root).length, preset.values.length, key);
    assert.equal(result.state.root.value, EXPECTED_ROOTS[key], `${key} root`);
    assert.deepEqual(checkInvariants(result.state.root), [], key);
    assert.deepEqual(result.frames.at(-1).state, result.state, `${key} last frame`);
    for (const entry of result.frames) {
      assert.deepEqual(checkInvariants(entry.state.root), [], `${key}: ${entry.text}`);
    }
  }
});

test('loading replaces the old tree instead of merging with it', () => {
  const first = splayFrames({ root: null, nextId: 1 }, 'insert', { value: 999 });
  const loaded = loadFrames(first.state, { preset: 'zig' });
  assert.deepEqual(valuesOf(loaded.state.root), [10, 20]);
  assert.ok(!valuesOf(loaded.state.root).includes(999));
  assert.deepEqual(loaded.state, { root: loaded.state.root, nextId: 3 });
});

test('an unknown dataset is refused', () => {
  const { error } = loadFrames({ root: null, nextId: 1 }, { preset: 'nope' });
  assert.match(error, /Unknown Splay dataset: nope/);
});

test('the registered operations run end to end', () => {
  const start = initialState('splay');
  const inserted = applyOperation('splay', start, 'insert', { value: 50 });
  assert.equal(inserted.state.root.value, 50);

  const found = applyOperation('splay', inserted.state, 'find', { value: 50 });
  assert.equal(found.state.root.value, 50);
  assert.ok(found.frames.some((entry) => entry.detail?.found === true));

  const deleted = applyOperation('splay', inserted.state, 'delete', { value: 50 });
  assert.equal(deleted.state.root, null);
  assert.ok(deleted.frames.some((entry) => entry.detail?.deleted === true));

  const loaded = applyOperation('splay', inserted.state, 'load', { preset: 'worked' });
  assert.equal(valuesOf(loaded.state.root).length, 7);
});

test('a seeded splay run can still be searched after loading', () => {
  const seeded = applyOperation('splay', initialState('splay'), 'load', { preset: 'worked' });
  const found = splayFrames(seeded.state, 'find', { value: 20 });
  assert.equal(found.state.root.value, 20);
  assert.deepEqual(checkInvariants(found.state.root), []);
});

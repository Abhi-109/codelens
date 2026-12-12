import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPARE_TYPES,
  buildCompare,
  compareDataset,
  comparePair,
  treeHeight,
} from './treeCompare.js';
import { insertFrames as avlInsert } from './avl.js';
import { insertFrames as splayInsert } from './splay.js';
import { checkInvariants, height, inorder } from './tree.js';

const SEQUENCES = [
  [50, 70, 30, 10, 20, 90, 80],
  [1, 2, 3, 4, 5],
  [5, 1, 4, 2, 3],
];

const replayRotations = (insert, values) => {
  let state = { root: null, nextId: 1 };
  let rotations = 0;
  for (const value of values) {
    const result = insert(state, { value });
    assert.ok(!result.error, result.error);
    state = result.state;
    rotations += result.frames.filter((entry) => entry.detail?.phase === 'rotate').length;
  }
  return { state, rotations };
};

test('both builds hold the same keys as the sequence, whatever its order', () => {
  for (const values of SEQUENCES) {
    const pair = comparePair(values);
    assert.ok(!pair.error, pair.error);
    const sorted = [...values].sort((a, b) => a - b);
    assert.deepEqual(pair.avl.keys, sorted, `AVL ${values.join(',')}`);
    assert.deepEqual(pair.splay.keys, sorted, `Splay ${values.join(',')}`);
    assert.deepEqual(checkInvariants(pair.avl.state.root, { avl: true }), []);
    assert.deepEqual(checkInvariants(pair.splay.state.root), []);
  }
});

test('sorted inserts stay shallow in AVL and become a chain in Splay', () => {
  const { avl, splay } = comparePair([1, 2, 3, 4, 5]);
  assert.equal(avl.facts.height, 3);
  assert.equal(avl.facts.root, 2);
  assert.equal(splay.facts.height, 5);
  assert.equal(splay.facts.root, 5);
  assert.ok(avl.facts.rotations > 0, 'AVL rotated to stay balanced');
});

test('the facts are measured from the state the engine returned', () => {
  for (const type of COMPARE_TYPES) {
    const insert = type === 'avl' ? avlInsert : splayInsert;
    for (const values of SEQUENCES) {
      const built = buildCompare(type, values);
      const replayed = replayRotations(insert, values);
      assert.deepEqual(built.state, replayed.state, `${type} ${values.join(',')}`);
      assert.equal(built.facts.count, built.keys.length);
      assert.equal(built.facts.height, treeHeight(built.state.root));
      assert.equal(built.facts.root, built.state.root?.value ?? null);
      assert.equal(built.facts.rotations, replayed.rotations, `${type} rotations`);
    }
  }
});

test('a measured height agrees with every stored AVL height', () => {
  const built = buildCompare('avl', SEQUENCES[0]);
  for (const node of inorder(built.state.root)) {
    assert.equal(height(node), treeHeight(node), `node ${node.value}`);
  }
});

test('two sequences produce different shapes from the same key set', () => {
  const ascending = buildCompare('splay', [1, 2, 3, 4, 5]);
  const mixed = buildCompare('splay', [4, 2, 5, 1, 3]);
  assert.deepEqual(ascending.keys, mixed.keys);
  assert.notEqual(ascending.facts.height, mixed.facts.height);
  assert.notEqual(ascending.facts.root, mixed.facts.root);
});

test('an unknown type, an empty sequence or a non-number is refused', () => {
  assert.match(buildCompare('bst', [1]).error, /Unknown tree type: bst/);
  assert.match(buildCompare('avl', []).error, /at least one value/);
  assert.match(buildCompare('avl', [1, 'x']).error, /numeric values/);
});

test('compareDataset uses the page preset and falls back to its own default', () => {
  assert.deepEqual(compareDataset('avl', 'sorted').values, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(compareDataset('avl', 'sorted').preset, 'sorted');
  // A Splay dataset is not an AVL preset, so the AVL page keeps its default.
  assert.equal(compareDataset('avl', 'worked').preset, 'zigzag');
  assert.equal(compareDataset('splay', 'worked').preset, 'worked');
  assert.equal(compareDataset('splay', 'nope').preset, 'worked');
  assert.match(compareDataset('bst', 'zigzag').error, /Unknown tree type: bst/);
});

test('building twice is deterministic', () => {
  const first = comparePair(SEQUENCES[0]);
  const second = comparePair(SEQUENCES[0]);
  assert.deepEqual(first.avl, second.avl);
  assert.deepEqual(first.splay, second.splay);
  assert.deepEqual(compareDataset('splay', 'zig'), compareDataset('splay', 'zig'));
});

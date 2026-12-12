import test from 'node:test';
import assert from 'node:assert/strict';
import { findFrames } from './splay.js';
import { checkInvariants, inorder } from './tree.js';

/** Build a deterministic BST state from insertion order, with stable ids. */
function treeOf(values) {
  let root = null;
  let nextId = 1;
  for (const value of values) {
    const node = { value, id: nextId, left: null, right: null };
    nextId += 1;
    if (!root) {
      root = node;
      continue;
    }
    let at = root;
    while (true) {
      if (value < at.value) {
        if (!at.left) {
          at.left = node;
          break;
        }
        at = at.left;
      } else {
        if (!at.right) {
          at.right = node;
          break;
        }
        at = at.right;
      }
    }
  }
  return { root, nextId };
}

const valuesOf = (root) => inorder(root).map((node) => node.value);
const rotations = (frames) => frames.filter((entry) => entry.detail?.phase === 'rotate');

test('a single zig lifts a child: one rotation, root at depth 1 reaching 0', () => {
  const { frames, state } = findFrames(treeOf([10, 20]), { value: 20 });
  const turns = rotations(frames);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].detail.splay, 'zig');
  assert.deepEqual(turns[0].detail.roles, { z: 2, y: 1 });
  assert.equal(turns[0].detail.depth, 1);
  assert.equal(turns[0].detail.remaining, 0);
  assert.equal(turns[0].detail.rotations, 1);
  assert.equal(turns[0].detail.rotation.kind, 'left');
  assert.equal(turns[0].detail.rotation.pivot, 1);
  assert.equal(turns[0].detail.rotation.to, 2);
  assert.equal(state.root.value, 20);
  assert.deepEqual(valuesOf(state.root), [10, 20]);
  assert.deepEqual(checkInvariants(state.root), []);
});

test('zig-zig rotates the parent first, then the node, and counts both', () => {
  const { frames, state } = findFrames(treeOf([10, 20, 30]), { value: 30 });
  const turns = rotations(frames);
  assert.equal(turns.length, 2);
  assert.ok(turns.every((entry) => entry.detail.splay === 'zig-zig'));
  assert.deepEqual(
    turns.map((entry) => entry.detail.rotation.pivot),
    [1, 2],
    'the grandparent rotates before the parent',
  );
  assert.deepEqual(
    turns.map((entry) => entry.detail.remaining),
    [1, 0],
    'the countdown reaches zero',
  );
  assert.deepEqual(
    turns.map((entry) => entry.detail.rotations),
    [1, 2],
  );
  assert.equal(state.root.value, 30);
  assert.deepEqual(valuesOf(state.root), [10, 20, 30]);
});

test('zig-zag rotates the node up twice, changing direction', () => {
  // 10 → right 30 → left 20
  const { frames, state } = findFrames(treeOf([10, 30, 20]), { value: 20 });
  const turns = rotations(frames);
  assert.equal(turns.length, 2);
  assert.ok(turns.every((entry) => entry.detail.splay === 'zig-zag'));
  assert.deepEqual(
    turns.map((entry) => entry.detail.rotation.kind),
    ['right', 'left'],
  );
  assert.deepEqual(
    turns.map((entry) => entry.detail.rotation.pivot),
    [2, 1],
  );
  assert.equal(state.root.value, 20);
  assert.deepEqual(valuesOf(state.root), [10, 20, 30]);
});

test('a hit is splayed to the root and marked found', () => {
  const { frames, state } = findFrames(treeOf([50, 30, 70, 20, 40]), { value: 20 });
  assert.equal(state.root.value, 20);
  const last = frames.at(-1);
  assert.equal(last.detail.found, true);
  assert.equal(last.detail.rotations, rotations(frames).length);
  assert.equal(last.marks.found[0], last.detail.node);
  assert.match(last.text, /Found 20/);
});

test('a miss splays the last node visited, not the missing key', () => {
  const { frames, state } = findFrames(treeOf([50, 30, 70, 20]), { value: 65 });
  const trail = frames
    .filter((entry) => entry.detail?.phase === 'compare')
    .map((entry) => entry.detail.node);
  assert.deepEqual(trail, [1, 3], 'the walk compares 50 then 70');
  const last = frames.at(-1);
  assert.equal(last.detail.found, false);
  assert.equal(last.detail.node, 3, '70 was the last node visited');
  assert.match(last.text, /65 is not in the tree/);
  assert.equal(state.root.value, 70);
  assert.deepEqual(valuesOf(state.root), [20, 30, 50, 70]);
});

test('a miss in a one-node tree needs no rotation', () => {
  const { frames, state } = findFrames(treeOf([10]), { value: 99 });
  assert.equal(rotations(frames).length, 0);
  assert.equal(state.root.value, 10);
  const last = frames.at(-1);
  assert.equal(last.detail.found, false);
  assert.equal(last.detail.rotations, 0);
});

test('searching an empty tree records one completed miss', () => {
  const { frames, state } = findFrames({ root: null, nextId: 1 }, { value: 5 });
  assert.equal(frames.length, 1);
  assert.equal(state.root, null);
  assert.equal(frames[0].detail.found, false);
  assert.equal(frames[0].detail.nodeCount, 0);
});

test('rotation frames carry a before tree that is the previous state', () => {
  const { frames } = findFrames(treeOf([10, 20, 30]), { value: 30 });
  const turns = rotations(frames);
  assert.equal(turns[0].detail.before.value, 10, 'the first before is the original root');
  const beforeSecond = turns[1].detail.before;
  assert.equal(beforeSecond.right.value, 30, 'the second before is after the first turn');
});

test('the last frame snapshot equals the returned engine state', () => {
  const { frames, state } = findFrames(treeOf([8, 3, 10, 1, 6]), { value: 1 });
  assert.deepEqual(frames.at(-1).state, state);
  assert.deepEqual(checkInvariants(state.root), []);
});

test('find is deterministic and does not mutate the input state', () => {
  const input = treeOf([50, 30, 70, 20, 40, 60, 80]);
  const snapshot = JSON.parse(JSON.stringify(input));
  const first = findFrames(input, { value: 60 });
  const second = findFrames(input, { value: 60 });
  assert.deepEqual(input, snapshot);
  assert.deepEqual(first.frames, second.frames);
  assert.deepEqual(first.state, second.state);
});

test('a non-numeric key is refused', () => {
  const { error } = findFrames(treeOf([10]), { value: 'ten' });
  assert.match(error, /number/);
});

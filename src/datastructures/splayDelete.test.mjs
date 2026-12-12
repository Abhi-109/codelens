import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteFrames } from './splay.js';
import { checkInvariants, inorder } from './tree.js';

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
const turns = (frames) => frames.filter((entry) => entry.detail?.phase === 'rotate');

test('deleting the only node empties the tree', () => {
  const { frames, state } = deleteFrames(treeOf([10]), { value: 10 });
  assert.equal(state.root, null);
  assert.equal(frames.at(-1).detail.deleted, true);
  assert.equal(frames.at(-1).detail.nodeCount, 0);
  assert.equal(turns(frames).length, 0);
});

test('a missing key is splayed like a search miss and nothing is deleted', () => {
  const before = treeOf([50, 30, 70, 20]);
  const snapshot = JSON.parse(JSON.stringify(before));
  const { frames, state } = deleteFrames(before, { value: 65 });
  assert.deepEqual(before, snapshot, 'the caller state is not mutated');
  const last = frames.at(-1);
  assert.equal(last.detail.deleted, false);
  assert.equal(last.detail.missing, true);
  assert.equal(last.detail.nodeCount, 4);
  assert.equal(state.root.value, 70);
  assert.deepEqual(valuesOf(state.root), [20, 30, 50, 70]);
  assert.deepEqual(checkInvariants(state.root), []);
});

test('deleting the minimum takes the no-left branch', () => {
  const { frames, state } = deleteFrames(treeOf([50, 30, 70, 20, 40, 60, 80]), { value: 20 });
  const last = frames.at(-1);
  assert.equal(last.detail.deleted, true);
  assert.equal(last.detail.nodeCount, 6);
  assert.deepEqual(valuesOf(state.root), [30, 40, 50, 60, 70, 80]);
  assert.match(last.text, /no left subtree/);
  assert.deepEqual(checkInvariants(state.root), []);
});

test('deleting the maximum takes the no-right branch', () => {
  const { frames, state } = deleteFrames(treeOf([50, 30, 70, 20, 40, 60, 80]), { value: 80 });
  const last = frames.at(-1);
  assert.equal(last.detail.deleted, true);
  assert.deepEqual(valuesOf(state.root), [20, 30, 40, 50, 60, 70]);
  assert.match(last.text, /no right subtree/);
});

test('a two-children delete joins through the largest key on the left', () => {
  const { frames, state } = deleteFrames(treeOf([50, 30, 70, 20, 40, 60, 80]), { value: 50 });
  const last = frames.at(-1);
  assert.equal(last.detail.deleted, true);
  assert.equal(last.detail.joined, 5, '40 is the max of the left subtree');
  assert.equal(state.root.value, 40);
  assert.deepEqual(valuesOf(state.root), [20, 30, 40, 60, 70, 80]);
  assert.equal(last.detail.nodeCount, 6);
  assert.deepEqual(checkInvariants(state.root), []);
  const split = frames.find((entry) => entry.detail?.phase === 'split');
  assert.equal(split.detail.joined, 5);
  assert.ok(frames.some((entry) => entry.text.startsWith('Join:')));
});

test('an interior key is splayed, joined and unlinked once', () => {
  const { frames, state } = deleteFrames(treeOf([50, 30, 70, 20, 40, 60, 80]), { value: 30 });
  assert.deepEqual(valuesOf(state.root), [20, 40, 50, 60, 70, 80]);
  assert.equal(state.root.value, 20);
  assert.equal(frames.at(-1).detail.deleted, true);
  assert.equal(frames.at(-1).detail.rotations, turns(frames).length);
});

test('every intermediate frame is a valid BST with no lost keys', () => {
  const { frames } = deleteFrames(treeOf([50, 30, 70, 20, 40, 60, 80]), { value: 50 });
  for (const entry of frames) {
    assert.deepEqual(checkInvariants(entry.state.root), [], entry.text);
    const values = valuesOf(entry.state.root);
    assert.equal(new Set(values).size, values.length, 'no key appears twice');
  }
});

test('the final frame snapshot equals the returned state', () => {
  const { frames, state } = deleteFrames(treeOf([9, 5, 13, 2, 7, 11, 15]), { value: 13 });
  assert.deepEqual(frames.at(-1).state, state);
  assert.deepEqual(checkInvariants(state.root), []);
  assert.equal(frames.at(-1).detail.rotations, turns(frames).length);
});

test('a delete is deterministic', () => {
  const input = treeOf([50, 30, 70, 20, 40, 60, 80]);
  const first = deleteFrames(input, { value: 30 });
  const second = deleteFrames(input, { value: 30 });
  assert.deepEqual(first, second);
});

test('ids survive a delete and stay unique', () => {
  const { state } = deleteFrames(treeOf([50, 30, 70, 20, 40]), { value: 50 });
  const ids = inorder(state.root).map((node) => node.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => id !== 1), 'the deleted id 1 is gone');
});

test('deleting from an empty tree records one miss', () => {
  const { frames, state } = deleteFrames({ root: null, nextId: 1 }, { value: 4 });
  assert.equal(state.root, null);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].detail.missing, true);
  assert.equal(frames[0].detail.deleted, false);
});

test('delete refuses a key that is not a number', () => {
  const { error } = deleteFrames(treeOf([10]), { value: 'ten' });
  assert.match(error, /number/);
});

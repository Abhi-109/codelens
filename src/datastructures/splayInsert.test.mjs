import test from 'node:test';
import assert from 'node:assert/strict';
import { insertFrames, splayFrames } from './splay.js';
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

test('the first insert becomes the root without rotating', () => {
  const { frames, state } = insertFrames({ root: null, nextId: 1 }, { value: 42 });
  assert.equal(state.root.value, 42);
  assert.equal(state.root.id, 1);
  assert.equal(turns(frames).length, 0);
  const last = frames.at(-1);
  assert.equal(last.detail.phase, 'done');
  assert.equal(last.detail.inserted, true);
  assert.equal(last.detail.rotations, 0);
});

test('a new leaf is splayed to the root', () => {
  const { frames, state } = insertFrames(treeOf([10]), { value: 20 });
  const all = turns(frames);
  assert.equal(all.length, 1);
  assert.equal(all[0].detail.splay, 'zig');
  assert.equal(state.root.value, 20);
  assert.deepEqual(valuesOf(state.root), [10, 20]);
  assert.deepEqual(checkInvariants(state.root), []);
});

test('a right-leaning chain uses zig-zig and rotates the grandparent first', () => {
  const { frames, state } = insertFrames(treeOf([10, 20, 30]), { value: 40 });
  const all = turns(frames);
  assert.equal(all.length, 3, 'zig-zig at 20 and 30, then a zig at 10');
  assert.deepEqual(
    all.map((entry) => entry.detail.splay),
    ['zig-zig', 'zig-zig', 'zig'],
  );
  assert.deepEqual(
    all.map((entry) => entry.detail.rotation.pivot),
    [2, 3, 1],
    'the grandparent (20) turns before the parent (30)',
  );
  assert.equal(state.root.value, 40);
  assert.deepEqual(valuesOf(state.root), [10, 20, 30, 40]);
  assert.equal(frames.at(-1).detail.rotations, 3);
});

test('an opposite-leaning path uses zig-zag on insert', () => {
  const { frames, state } = insertFrames(treeOf([10, 30, 20]), { value: 25 });
  const all = turns(frames);
  assert.equal(all.length, 3, 'zig-zag at 20 and 30, then a zig at 10');
  assert.deepEqual(
    all.map((entry) => entry.detail.splay),
    ['zig-zag', 'zig-zag', 'zig'],
  );
  assert.deepEqual(
    all.map((entry) => entry.detail.rotation.kind),
    ['left', 'right', 'left'],
  );
  assert.equal(state.root.value, 25);
  assert.deepEqual(valuesOf(state.root), [10, 20, 25, 30]);
});

test('a duplicate is refused, the tree untouched and no id consumed', () => {
  const input = treeOf([10, 20, 30]);
  const snapshot = JSON.parse(JSON.stringify(input));
  const { frames, state } = insertFrames(input, { value: 20 });
  assert.deepEqual(input, snapshot, 'the caller state is not mutated');
  assert.deepEqual(state, input, 'the returned state is unchanged');
  assert.equal(turns(frames).length, 0);
  assert.equal(frames.at(-1).detail.duplicate, true);
  assert.equal(frames.at(-1).detail.rotations, 0);
  assert.match(frames.at(-1).text, /keeps one copy/);
});

test('a duplicate at the root is refused before any descent', () => {
  const input = treeOf([50, 30, 70]);
  const { frames, state } = insertFrames(input, { value: 50 });
  assert.deepEqual(state, input);
  assert.equal(frames.length, 2, 'one compare and the refusal');
  assert.equal(frames[1].detail.duplicate, true);
});

test('insert frames count rotations exactly once', () => {
  const { frames } = insertFrames(treeOf([50, 30, 70, 20, 40]), { value: 10 });
  const all = turns(frames);
  assert.equal(all.length, 3);
  assert.deepEqual(
    all.map((entry) => entry.detail.rotations),
    [1, 2, 3],
  );
  assert.equal(frames.at(-1).detail.rotations, all.length);
});

test('the last frame snapshot equals the returned state', () => {
  const { frames, state } = insertFrames(treeOf([8, 3, 10, 1]), { value: 6 });
  assert.deepEqual(frames.at(-1).state, state);
  assert.deepEqual(checkInvariants(state.root), []);
  assert.deepEqual(valuesOf(state.root), [1, 3, 6, 8, 10]);
});

test('two inserts produce the same frames and ids', () => {
  const input = treeOf([40, 20, 60]);
  const snapshot = JSON.parse(JSON.stringify(input));
  const once = insertFrames(input, { value: 10 });
  const twice = insertFrames(input, { value: 10 });
  assert.deepEqual(input, snapshot);
  assert.deepEqual(once, twice);
  assert.equal(once.state.nextId, 5, 'the new node consumed id 4');
});

test('the splay dispatcher routes insert and refuses unknown operations', () => {
  const viaDispatcher = splayFrames(treeOf([10]), 'insert', { value: 5 });
  assert.equal(viaDispatcher.state.root.value, 5);
  assert.match(splayFrames(treeOf([10]), 'rotate', { value: 5 }).error, /Unsupported/);
});

test('insert refuses a key that is not a number', () => {
  const { error } = insertFrames(treeOf([10]), { value: 'ten' });
  assert.match(error, /number/);
});

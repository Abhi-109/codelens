import test from 'node:test';
import assert from 'node:assert/strict';
import { insertFrames } from './avl.js';
import { checkInvariants, height, inorder } from './tree.js';

const START = { root: null, nextId: 1 };

const grow = (values, start = START) => {
  let state = start;
  let last = null;
  for (const value of values) {
    last = insertFrames(state, { value });
    assert.ok(!last.error, last.error);
    state = last.state;
  }
  return { state, frames: last.frames };
};

const valuesOf = (root) => inorder(root).map((node) => node.value);

const assertValid = (state, label = '') => {
  assert.deepEqual(checkInvariants(state.root, { avl: true }), [], label);
  if (state.root) assert.equal(state.root.height, height(state.root), `${label}: stored root height`);
};

const rotationFrames = (frames) => frames.filter((entry) => entry.detail?.phase === 'rotate');

test('the LL case names the case, marks z, y and x, and rotates right once', () => {
  const { state, frames } = grow([30, 20, 10]);
  assert.deepEqual(valuesOf(state.root), [10, 20, 30]);
  assert.equal(state.root.value, 20);
  assert.equal(state.root.left.value, 10);
  assert.equal(state.root.right.value, 30);
  assertValid(state);

  const rotations = rotationFrames(frames);
  assert.equal(rotations.length, 2, 'a before frame and an after frame');
  const [before, after] = rotations;
  assert.equal(before.detail.case, 'LL');
  assert.match(before.text, /LL/);
  assert.match(before.text, /Rotate right at 30/);
  assert.deepEqual(before.marks.z, [1]);
  assert.deepEqual(before.marks.y, [2]);
  assert.deepEqual(before.marks.x, [3]);
  assert.deepEqual(after.detail.roles, { z: 1, y: 2, x: 3 });
  assert.deepEqual(after.detail.rotation, { kind: 'right', pivot: 1, from: null, to: 2 });
  assert.equal(after.detail.before.value, 30, 'the after frame keeps the pre-rotation tree');
  assert.match(after.text, /After the right rotation at 30/);
  assert.equal(frames.at(-1).detail.rotations, 1);
  assert.match(frames.at(-1).text, /One rotation was enough/);
});

test('the RR case mirrors LL with a left rotation', () => {
  const { state, frames } = grow([10, 20, 30]);
  assert.equal(state.root.value, 20);
  assert.deepEqual(valuesOf(state.root), [10, 20, 30]);
  assertValid(state);

  const rotations = rotationFrames(frames);
  assert.equal(rotations.length, 2);
  assert.equal(rotations[0].detail.case, 'RR');
  assert.match(rotations[0].text, /Rotate left at 10/);
  assert.deepEqual(rotations[0].detail.roles, { z: 1, y: 2, x: 3 });
  assert.deepEqual(rotations[1].detail.rotation, { kind: 'left', pivot: 1, from: null, to: 2 });
});

test('the LR case is two visible rotations, each with before and after', () => {
  const { state, frames } = grow([30, 10, 20]);
  assert.equal(state.root.value, 20);
  assert.deepEqual(valuesOf(state.root), [10, 20, 30]);
  assertValid(state);

  const rotations = rotationFrames(frames);
  assert.equal(rotations.length, 4, 'before, first after, second before, second after');
  assert.deepEqual(
    rotations.map((entry) => entry.detail.case),
    ['LR', 'LR', 'LR', 'LR'],
  );
  assert.deepEqual(
    rotations.map((entry) => entry.detail.rotation.kind),
    ['left', 'left', 'right', 'right'],
  );
  assert.match(rotations[0].text, /Rotate left at 10 first, then right at 30/);
  assert.match(rotations[1].text, /After the left rotation at 10/);
  assert.match(rotations[2].text, /^Now rotate right at 30/);
  assert.match(rotations[3].text, /After the right rotation at 30/);
  assert.deepEqual(rotations[0].detail.roles, { z: 1, y: 2, x: 3 });
  assert.equal(rotations[0].detail.rotation.to, 3, 'the grandchild becomes the subtree root');
  assert.equal(frames.at(-1).detail.rotations, 2);
  assert.match(frames.at(-1).text, /double rotation/);
});

test('the RL case is two visible rotations in the other order', () => {
  const { state, frames } = grow([10, 30, 20]);
  assert.equal(state.root.value, 20);
  assert.deepEqual(valuesOf(state.root), [10, 20, 30]);
  assertValid(state);

  const rotations = rotationFrames(frames);
  assert.equal(rotations.length, 4);
  assert.deepEqual(
    rotations.map((entry) => entry.detail.rotation.kind),
    ['right', 'right', 'left', 'left'],
  );
  assert.match(rotations[0].text, /Rotate right at 30 first, then left at 10/);
});

test('an insertion never needs a second rotation event', () => {
  const sequences = [
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    [10, 20, 30, 40, 50, 60, 70],
    [50, 25, 75, 10, 30, 60, 80, 5, 15, 27, 55, 90],
    [41, 20, 65, 11, 29, 50, 91, 8, 15, 26, 32, 47, 58, 72, 99],
  ];
  for (const sequence of sequences) {
    let state = START;
    for (const value of sequence) {
      const result = insertFrames(state, { value });
      assert.ok(!result.error, result.error);
      const cases = new Set(
        result.frames.filter((entry) => entry.detail?.case).map((entry) => entry.detail.case),
      );
      assert.ok(cases.size <= 1, `inserting ${value} names one case, not ${[...cases]}`);
      assert.ok(result.frames.at(-1).detail.rotations <= 2);
      assert.deepEqual(checkInvariants(result.state.root, { avl: true }), []);
      state = result.state;
    }
    assertValid(state);
  }

  const sorted = grow(Array.from({ length: 20 }, (_, index) => index + 1)).state;
  assert.equal(valuesOf(sorted.root).length, 20);
  assert.ok(sorted.root.height <= 5, `a sorted 20-key AVL tree is height ${sorted.root.height}`);
});

test('ids are deterministic, unique and survive rotations', () => {
  const one = grow([30, 20, 10]);
  const two = grow([30, 20, 10]);
  assert.deepEqual(one.state, two.state);
  assert.deepEqual(one.frames, two.frames, 'the whole story is deterministic');

  const ids = inorder(one.state.root).map((node) => node.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(one.state.root.id, 2, 'the node that moved up keeps its id');
  assert.equal(inorder(one.state.root).find((node) => node.value === 30).id, 1);
  assert.equal(one.state.nextId, 4);
});

test('a duplicate is refused without touching the tree or the id counter', () => {
  const { state } = grow([10, 5, 15]);
  const before = JSON.parse(JSON.stringify(state));
  const result = insertFrames(state, { value: 15 });
  assert.ok(!result.error);
  assert.deepEqual(result.state, before, 'state is untouched');
  assert.equal(result.state.nextId, before.nextId, 'no id is consumed');
  assert.equal(result.frames.length, 2, 'one compare, then the refusal');
  assert.match(result.frames.at(-1).text, /already in the tree/);
  assert.deepEqual(result.frames.at(-1).marks.found, [3]);
  assertValid(result.state);
});

test('non-numeric input is an error, not an empty story', () => {
  assert.match(insertFrames(START, { value: 'abc' }).error, /Type a number/);
  assert.match(insertFrames(START, {}).error, /Type a number/);
});

test('each insertion frame is a valid AVL tree and the story ends where the state ends', () => {
  const { state } = grow([50, 25, 75, 10, 30, 60, 80, 5, 65, 70]);
  let running = START;
  for (const value of [50, 25, 75, 10, 30, 60, 80, 5, 65, 70]) {
    const result = insertFrames(running, { value });
    running = result.state;
    assert.equal(result.frames.at(-1).state.root?.value, result.state.root.value);
    assert.deepEqual(result.frames.at(-1).state, result.state);
    const count = inorder(result.state.root).length;
    for (const entry of result.frames) {
      // An intermediate frame may show the tree before the rotation that fixes
      // it, so only balance is allowed to be violated; the bookkeeping must not be.
      const violations = checkInvariants(entry.state.root, { avl: true }).filter(
        (entry) => entry.kind !== 'balance',
      );
      assert.deepEqual(violations, []);
      const size = inorder(entry.state.root).length;
      assert.ok(size === count || size === count - 1, 'a frame is the tree before or after the insert');
    }
  }
  assert.equal(valuesOf(state.root).length, 10);
});

test('the walk-up shows the real height and balance factor before the rotation', () => {
  const { frames } = grow([30, 20, 10]);
  const z = frames.find(
    (entry) => entry.detail?.phase === 'walk-up' && entry.detail.balance === 2,
  );
  assert.ok(z, 'the unbalanced ancestor is shown');
  assert.equal(z.detail.node, 1);
  assert.equal(z.detail.height, 3);
  assert.match(z.text, /balance factor 2/);
  assert.match(z.text, /unbalanced/);
  assert.deepEqual(z.marks.active, [1]);
  assert.deepEqual(z.detail.path, [1, 2], 'the path to the ancestor, not to the new leaf');

  const balanced = frames.filter((entry) => entry.detail?.phase === 'walk-up' && entry.marks.done.length);
  assert.ok(balanced.length >= 1);
  assert.match(balanced[0].text, /Balanced here/);
  assert.match(frames.at(-1).text, /^Balanced\. 3 nodes, height 2/);
});

test('inserting the first value makes it the root', () => {
  const result = insertFrames(START, { value: 7 });
  assert.ok(!result.error);
  assert.equal(result.state.root.value, 7);
  assert.equal(result.state.root.id, 1);
  assert.equal(result.state.root.height, 1);
  assert.equal(result.state.nextId, 2);
  assert.equal(result.frames.length, 1);
  assert.match(result.frames[0].text, /as the root/);
  assert.deepEqual(result.frames[0].detail, {
    phase: 'done',
    node: 1,
    nodeCount: 1,
    height: 1,
    balance: 0,
    path: [1],
    rotations: 0,
  });
});

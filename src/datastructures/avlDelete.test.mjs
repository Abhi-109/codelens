import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteFrames, insertFrames } from './avl.js';
import { checkInvariants, height, inorder } from './tree.js';

const START = { root: null, nextId: 1 };

const build = (values) => {
  let state = START;
  for (const value of values) {
    const result = insertFrames(state, { value });
    assert.ok(!result.error, result.error);
    state = result.state;
  }
  return state;
};

const valuesOf = (root) => inorder(root).map((node) => node.value);
const idsOf = (root) => inorder(root).map((node) => node.id);
const rotationFrames = (frames) => frames.filter((entry) => entry.detail?.phase === 'rotate');
/** Only the frames drawn after a turn; the case and "Now rotate" frames
 *  announce a turn instead of showing its result. */
const turns = (frames) => rotationFrames(frames).filter((entry) => entry.detail.after);

const assertValid = (state, label = '') => {
  assert.deepEqual(checkInvariants(state.root, { avl: true }), [], label);
  if (state.root) {
    assert.equal(state.root.height, height(state.root), `${label}: stored root height`);
  }
};

test('deleting a leaf unlinks it and leaves a valid tree', () => {
  const state = build([50, 30, 70, 20, 40]);
  const result = deleteFrames(state, { value: 20 });
  assert.ok(!result.error, result.error);
  assert.deepEqual(valuesOf(result.state.root), [30, 40, 50, 70]);
  assertValid(result.state);
  assert.equal(result.state.nextId, state.nextId, 'a deletion consumes no id');

  const first = result.frames[0];
  assert.equal(first.detail.phase, 'find');
  assert.deepEqual(first.marks.compare, [first.detail.node]);
  assert.match(first.text, /Compare 20 with 50: go left/);

  const target = result.frames.find((entry) => entry.detail?.phase === 'target');
  assert.equal(target.detail.kind, 'leaf');
  assert.deepEqual(target.marks.target, [target.detail.node]);
  assert.match(target.text, /is a leaf/);

  const removal = result.frames.find((entry) => entry.detail?.phase === 'delete');
  assert.equal(removal.detail.kind, 'leaf');
  assert.equal(removal.detail.nodeCount, 4);
  assert.match(removal.text, /parent's pointer becomes null/);
});

test('a one-child node is replaced by its child', () => {
  const state = build([50, 30, 70, 20]);
  const result = deleteFrames(state, { value: 30 });
  assert.deepEqual(valuesOf(result.state.root), [20, 50, 70]);
  assert.equal(result.state.root.left.value, 20);
  assertValid(result.state);

  const target = result.frames.find((entry) => entry.detail?.phase === 'target');
  assert.equal(target.detail.kind, 'one-child');
  assert.match(target.text, /one child \(20\)/);
  const removal = result.frames.find((entry) => entry.detail?.phase === 'delete');
  assert.equal(removal.detail.kind, 'one-child');
  assert.match(removal.text, /its one child 20 takes its place/);
});

test('a two-children node takes its successor value and the successor node is removed', () => {
  const state = build([70, 10, 30, 50, 40, 60, 80, 20]);
  const targetId = inorder(state.root).find((node) => node.value === 30).id;
  const successorId = inorder(state.root).find((node) => node.value === 40).id;

  const result = deleteFrames(state, { value: 30 });
  assert.ok(!result.error, result.error);
  assert.deepEqual(valuesOf(result.state.root), [10, 20, 40, 50, 60, 70, 80]);
  assert.equal(inorder(result.state.root).find((node) => node.value === 40).id, targetId);
  assert.equal(idsOf(result.state.root).includes(successorId), false);
  assertValid(result.state);

  const copy = result.frames.find((entry) => entry.detail?.phase === 'copy');
  assert.equal(copy.detail.oldValue, 30);
  assert.equal(copy.detail.value, 40);
  assert.equal(copy.detail.node, targetId);
  assert.deepEqual(copy.marks.target, [targetId]);
  assert.deepEqual(copy.marks.successor, [successorId]);
  assert.match(copy.text, /Copy 40 into the node that held 30/);
  assert.equal(
    valuesOf(copy.state.root).includes(30),
    true,
    'the copy frame still shows the valid pre-copy tree',
  );

  const removal = result.frames.find((entry) => entry.detail?.phase === 'delete');
  assert.equal(removal.detail.kind, 'successor');
  assert.equal(removal.detail.value, 40);
  assert.equal(removal.detail.oldValue, 30);
  assert.deepEqual(removal.detail.ghost, { id: targetId, value: 30 });
  assert.match(removal.text, /Replace 30 with 40 and remove the successor node 40/);
});

test('a successor with a right child hands that child to its parent', () => {
  const state = build([50, 30, 70, 20, 80]);
  const result = deleteFrames(state, { value: 50 });
  assert.deepEqual(valuesOf(result.state.root), [20, 30, 70, 80]);
  assert.equal(result.state.root.value, 70);
  assert.equal(result.state.root.right.value, 80);
  assertValid(result.state);
  const removal = result.frames.find((entry) => entry.detail?.phase === 'delete');
  assert.match(removal.text, /its right child 80 takes its place/);
  assert.deepEqual(removal.detail.ghost, { id: state.root.id, value: 50 });
});

test('deleting the root with two children keeps the tree and its ids consistent', () => {
  const state = build([10, 20, 30]);
  const result = deleteFrames(state, { value: 20 });
  assert.deepEqual(valuesOf(result.state.root), [10, 30]);
  assert.equal(result.state.root.value, 30);
  assertValid(result.state);
});

test('deleting the only node leaves an empty tree and says so', () => {
  const state = build([12]);
  const result = deleteFrames(state, { value: 12 });
  assert.equal(result.state.root, null);
  assert.equal(result.state.nextId, 2);
  const final = result.frames.at(-1);
  assert.equal(final.detail.phase, 'done');
  assert.equal(final.detail.nodeCount, 0);
  assert.equal(final.text, 'The tree is empty.');
});

test('a missing value is not an error and changes nothing', () => {
  const state = build([50, 30, 70]);
  const before = JSON.parse(JSON.stringify(state));
  const result = deleteFrames(state, { value: 42 });
  assert.ok(!result.error);
  assert.deepEqual(result.state, before);
  assert.equal(result.state.nextId, before.nextId);
  const final = result.frames.at(-1);
  assert.equal(final.detail.found, false);
  assert.match(final.text, /42 is not in the tree/);
  assert.equal(rotationFrames(result.frames).length, 0);
});

test('empty and non-numeric input are errors, not empty stories', () => {
  assert.match(deleteFrames(START, { value: 5 }).error, /tree is empty/);
  assert.match(deleteFrames(build([5]), { value: 'abc' }).error, /Type a number/);
  assert.match(deleteFrames(build([5]), {}).error, /Type a number/);
});

test('a deletion can rebalance more than one ancestor', () => {
  const values = [110, 10, 80, 60, 100, 120, 90, 70, 40, 160, 130, 140, 170, 200, 180, 30, 150, 20, 190, 50];
  const state = build(values);
  assertValid(state, 'before delete');

  const result = deleteFrames(state, { value: 110 });
  assertValid(result.state, 'after delete');
  assert.equal(valuesOf(result.state.root).length, 19);
  assert.equal(valuesOf(result.state.root).includes(110), false, 'the key is gone');
  assert.equal(result.state.nextId, state.nextId, 'a deletion consumes no id');

  const checks = result.frames.filter(
    (entry) => entry.detail?.phase === 'walk-up' && /unbalanced/.test(entry.text),
  );
  assert.ok(checks.length >= 2, `expected a cascade of unbalanced checks, saw ${checks.length}`);
  const final = result.frames.at(-1);
  assert.equal(final.detail.rotations, 3);
  assert.match(final.text, /a deletion can need one at each ancestor/);

  const balanced = result.frames.filter(
    (entry) => entry.detail?.phase === 'walk-up' && /Balanced here/.test(entry.text),
  );
  assert.ok(balanced.length >= 1, 'the walk keeps checking above a rotation');
});

test('a balanced heavy child still needs only one rotation, and the story says why', () => {
  const state = build([10, 20, 80, 50, 30, 40, 70, 60]);
  const result = deleteFrames(state, { value: 30 });
  assertValid(result.state);
  const explained = result.frames.find((entry) => /balanced on both sides/.test(entry.text));
  assert.ok(explained, 'the balance-factor-0 case is explained');
  assert.equal(explained.detail.phase, 'rotate');
  assert.ok(['LL', 'RR'].includes(explained.detail.case));
});

test('a double rotation during deletion draws every turn with its real pivot', () => {
  const state = build([70, 10, 30, 50, 40, 60, 80, 20]);
  const result = deleteFrames(state, { value: 30 });
  assertValid(result.state);
  const rotated = turns(result.frames);
  assert.equal(rotated.length, 2);
  assert.deepEqual(rotated[0].detail.rotation.kind, 'left');
  assert.deepEqual(rotated[1].detail.rotation.kind, 'right');
  assert.equal(
    rotated[1].detail.rotation.to,
    rotated[0].detail.rotation.to,
    'the grandchild is the subtree root after both turns',
  );
  assert.deepEqual(
    rotated.map((entry) => entry.detail.case),
    ['LR', 'LR'],
  );
  assert.ok(rotated[0].detail.before, 'the after frame keeps the pre-rotation tree');
});

test('every deletion frame keeps valid heights and the story ends at the state', () => {
  let state = build([50, 25, 75, 10, 30, 60, 80, 5, 65, 70, 90, 55]);
  for (const value of [75, 10, 50, 90, 55]) {
    const result = deleteFrames(state, { value });
    assert.ok(!result.error, result.error);
    const count = valuesOf(result.state.root).length;
    assert.deepEqual(result.frames.at(-1).state, result.state);
    for (const entry of result.frames) {
      const violations = checkInvariants(entry.state.root, { avl: true }).filter(
        (item) => item.kind !== 'balance',
      );
      assert.deepEqual(violations, [], `frame ${entry.text}`);
      const size = valuesOf(entry.state.root).length;
      assert.ok(
        size === count || size === count + 1,
        `a frame is the tree before or after the removal, saw ${size} of ${count}`,
      );
    }
    state = result.state;
    assertValid(state, `after deleting ${value}`);
  }
});

test('deleting is deterministic and does not consume ids', () => {
  const state = build([40, 20, 60, 10, 30, 50, 70]);
  const one = deleteFrames(state, { value: 60 });
  const two = deleteFrames(state, { value: 60 });
  assert.deepEqual(one.state, two.state);
  assert.deepEqual(one.frames, two.frames);
  assert.equal(one.state.nextId, state.nextId);

  const next = insertFrames(one.state, { value: 65 });
  assert.equal(next.state.nextId, state.nextId + 1, 'the next insert still uses the next id');
  assertValid(next.state);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { treeDetailRows } from './treeDetail.js';
import { insertFrames } from './avl.js';

const terms = (rows) => rows.map((row) => row.term);
const valueOf = (rows, term) => rows.find((row) => row.term === term)?.value;

test('only tree frames get a tree readout', () => {
  assert.deepEqual(treeDetailRows(null), []);
  assert.deepEqual(treeDetailRows(undefined), []);
  assert.deepEqual(treeDetailRows({}), []);
  assert.deepEqual(
    treeDetailRows({ raw: 7, index: 2, probes: 1, count: 3, capacity: 7, load: 0.4 }),
    [],
    'a hash frame is not a tree frame',
  );
});

test('a rotation frame renders the engine values verbatim, never a recalculation', () => {
  // Height 99 and balance -7 are deliberately not what this tree would have:
  // the readout must print the frame's numbers, not walk the tree again.
  const detail = {
    phase: 'rotate',
    case: 'RL',
    roles: { z: 4, y: 9, x: 12 },
    rotation: { kind: 'right', pivot: 9, from: 4, to: 12 },
    node: 4,
    height: 99,
    balance: -7,
    path: [1, 4],
    before: { value: 'ignored' },
  };
  const rows = treeDetailRows(detail);
  assert.deepEqual(terms(rows), ['Phase', 'Case', 'Roles', 'Rotation', 'Path', 'Height', 'Balance']);
  assert.equal(valueOf(rows, 'Phase'), 'rotate');
  assert.equal(valueOf(rows, 'Case'), 'RL');
  assert.equal(valueOf(rows, 'Roles'), 'z 4 · y 9 · x 12');
  assert.equal(valueOf(rows, 'Rotation'), 'right at 9 (4 → 12)');
  assert.equal(valueOf(rows, 'Height'), '99');
  assert.equal(valueOf(rows, 'Balance'), '-7');
  assert.equal(valueOf(rows, 'Path'), '1 → 4');
});

test('a rotation at the root says so instead of printing null', () => {
  const rows = treeDetailRows({
    phase: 'rotate',
    rotation: { kind: 'left', pivot: 3, from: null, to: 5 },
  });
  assert.equal(valueOf(rows, 'Rotation'), 'left at 3 (root → 5)');
});

test('the delete classification comes from the frame, not from the tree', () => {
  const leaf = treeDetailRows({ phase: 'target', kind: 'leaf', node: 3, path: [1, 3] });
  assert.equal(valueOf(leaf, 'Delete case'), 'leaf');

  const successor = treeDetailRows({
    phase: 'delete',
    kind: 'successor',
    node: 8,
    oldValue: 5,
    nodeCount: 4,
    ghost: { id: 1, value: 5 },
  });
  assert.equal(valueOf(successor, 'Delete case'), 'successor');

  const explicit = treeDetailRows({ phase: 'target', deleteCase: 'two-children' });
  assert.equal(valueOf(explicit, 'Delete case'), 'two-children');

  const find = treeDetailRows({ phase: 'find', node: 2, value: 42 });
  assert.equal(valueOf(find, 'Delete case'), undefined, 'a search is not a delete case');
});

test('absent fields are omitted but real zeros are shown', () => {
  const rows = treeDetailRows({ phase: 'done', height: 0, balance: 0, path: [] });
  assert.deepEqual(terms(rows), ['Phase', 'Height', 'Balance']);
  assert.equal(valueOf(rows, 'Height'), '0');
  assert.equal(valueOf(rows, 'Balance'), '0');

  const minimal = treeDetailRows({ phase: 'find' });
  assert.deepEqual(minimal, [{ term: 'Phase', value: 'find' }]);
});

test('splay depth, levels left and rotation count are printed verbatim', () => {
  const rows = treeDetailRows({
    phase: 'rotate',
    case: 'zig-zig',
    depth: 4,
    remaining: 3,
    rotations: 0,
  });
  assert.equal(valueOf(rows, 'Depth'), '4');
  assert.equal(valueOf(rows, 'Levels left'), '3');
  assert.equal(valueOf(rows, 'Rotations'), '0', 'a zero rotation count is still shown');
});

test('the mapping does not mutate the frame detail it is given', () => {
  const detail = {
    phase: 'copy',
    node: 1,
    oldValue: 5,
    value: 8,
    ghost: { id: 1, value: 5 },
    path: [1],
  };
  const snapshot = JSON.parse(JSON.stringify(detail));
  treeDetailRows(detail);
  assert.deepEqual(detail, snapshot);
});

test('real insertion and deletion frames produce a complete readout', () => {
  const first = insertFrames({ root: null, nextId: 1 }, { value: 10 });
  const second = insertFrames(first.state, { value: 20 });
  const third = insertFrames(second.state, { value: 30 });

  const rotation = third.frames.find(
    (entry) => entry.detail?.phase === 'rotate' && entry.detail.case,
  );
  assert.ok(rotation, 'the third insert rotates');
  const rows = treeDetailRows(rotation.detail);
  assert.equal(valueOf(rows, 'Phase'), 'rotate');
  assert.equal(valueOf(rows, 'Case'), rotation.detail.case);
  assert.equal(valueOf(rows, 'Roles'), `z ${rotation.detail.roles.z} · y ${rotation.detail.roles.y} · x ${rotation.detail.roles.x}`);
  assert.equal(
    valueOf(rows, 'Rotation'),
    `${rotation.detail.rotation.kind} at ${rotation.detail.rotation.pivot} (root → ${rotation.detail.rotation.to})`,
  );
  assert.equal(valueOf(rows, 'Balance'), String(rotation.detail.balance));
});

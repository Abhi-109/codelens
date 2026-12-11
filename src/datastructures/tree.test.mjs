import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeNode,
  maxNodeId,
  height,
  balanceFactor,
  rotateLeft,
  rotateRight,
  inorder,
  minNode,
  maxNode,
  inorderSuccessor,
  checkInvariants,
  layoutTree,
} from './tree.js';

/* --- Fixtures ------------------------------------------------------------- */

const chain = (values) => {
  const root = makeNode(values[0]);
  let at = root;
  for (const value of values.slice(1)) {
    at.right = makeNode(value);
    at = at.right;
  }
  return root;
};

const balanced = (values, low = 0, high = values.length - 1) => {
  if (low > high) return null;
  const mid = Math.floor((low + high) / 2);
  const node = makeNode(values[mid]);
  node.left = balanced(values, low, mid - 1);
  node.right = balanced(values, mid + 1, high);
  return node;
};

const bst = (values) => {
  let root = null;
  for (const value of values) {
    if (!root) {
      root = makeNode(value);
      continue;
    }
    let at = root;
    while (true) {
      if (value < at.value) {
        if (!at.left) {
          at.left = makeNode(value);
          break;
        }
        at = at.left;
      } else {
        if (!at.right) {
          at.right = makeNode(value);
          break;
        }
        at = at.right;
      }
    }
  }
  return root;
};

const shape = (root) => {
  const { nodes, links, depth, width, height: boxHeight } = layoutTree(root, {
    keyOf: (at) => String(at.value),
  });
  return {
    nodes: nodes.map(({ key, x, y }) => ({ key, x, y })),
    links: links.map(({ key, from, to }) => ({ key, x1: from.x, y1: from.y, x2: to.x, y2: to.y })),
    depth,
    width,
    height: boxHeight,
  };
};

/* --- The BST regression pin ---------------------------------------------- */

/* This is the BST view's layout as it was before the shared engine, copied
 * verbatim apart from returning plain data. The shared layout must reproduce
 * its coordinates exactly, or the BST has to keep its own layout. */
function oldTreeLayout(root) {
  const nodes = [];
  let next = 0;
  let depth = 0;
  const walk = (at, level) => {
    if (!at) return;
    depth = Math.max(depth, level);
    walk(at.left, level + 1);
    nodes.push({ value: at.value, x: next, y: level });
    next += 1;
    walk(at.right, level + 1);
  };
  walk(root, 0);
  return { nodes, depth };
}

function oldPositions(root) {
  if (!root) return { nodes: [], depth: 0, width: 280, height: 100 };
  const { nodes, depth } = oldTreeLayout(root);
  const width = Math.max(280, nodes.length * 64);
  const height = (depth + 1) * 76 + 24;
  return {
    nodes: nodes.map((entry) => ({
      key: String(entry.value),
      x: nodes.length === 1 ? width / 2 : 40 + (entry.x * (width - 80)) / (nodes.length - 1),
      y: 38 + entry.y * 76,
    })),
    depth,
    width,
    height,
  };
}

test('the shared layout reproduces the old BST coordinates in every shape', () => {
  const shapes = [
    ['single node', makeNode(5)],
    ['right chain', chain([1, 2, 3, 4])],
    ['left chain', makeNode(4)],
    ['full tree', balanced([1, 2, 3, 4, 5, 6, 7])],
    ['mixed tree', bst([50, 30, 70, 20, 40, 60, 80, 35, 45, 65])],
    ['31-node tree', balanced(Array.from({ length: 31 }, (_, index) => index + 1))],
  ];
  shapes[2][1].left = chain([3, 2, 1]);

  for (const [label, root] of shapes) {
    const expected = oldPositions(root);
    const actual = shape(root);
    assert.deepEqual(
      { nodes: actual.nodes, depth: actual.depth, width: actual.width, height: actual.height },
      expected,
      label,
    );
  }

  const empty = layoutTree(null);
  assert.deepEqual(empty.nodes, []);
  assert.deepEqual(empty.links, []);
  assert.equal(empty.depth, 0);
  assert.equal(empty.width, 280);
  assert.equal(empty.height, 100);
});

test('the old coordinates are pinned by value, not just by the reference', () => {
  const single = shape(makeNode(5));
  assert.equal(single.width, 280);
  assert.equal(single.height, 100);
  assert.deepEqual(single.nodes, [{ key: '5', x: 140, y: 38 }]);

  const full = shape(balanced([1, 2, 3, 4, 5, 6, 7]));
  assert.equal(full.width, 448);
  assert.equal(full.height, 252);
  assert.deepEqual(
    full.nodes.map(({ key, y }) => ({ key, y })),
    [
      { key: '1', y: 190 },
      { key: '2', y: 114 },
      { key: '3', y: 190 },
      { key: '4', y: 38 },
      { key: '5', y: 190 },
      { key: '6', y: 114 },
      { key: '7', y: 190 },
    ],
  );
  const xs = full.nodes.map(({ x }) => x);
  xs.forEach((x, index) => assert.ok(Math.abs(x - (40 + (index * 368) / 6)) < 1e-9));
});

/* --- Layout properties ---------------------------------------------------- */

test('in-order nodes keep increasing x and never overlap', () => {
  const trees = [
    balanced([1, 2, 3, 4, 5, 6, 7]),
    bst([50, 30, 70, 20, 40, 60, 80, 35, 45, 65]),
    balanced(Array.from({ length: 31 }, (_, index) => index + 1)),
    chain(Array.from({ length: 12 }, (_, index) => index + 1)),
  ];

  for (const root of trees) {
    const { nodes } = shape(root);
    const keys = inorder(root).map((node) => String(node.value));
    assert.deepEqual(nodes.map((node) => node.key), keys, 'x order is the in-order order');
    for (let index = 1; index < nodes.length; index += 1) {
      assert.ok(nodes[index].x > nodes[index - 1].x, 'x strictly increases');
    }
    for (let a = 0; a < nodes.length; a += 1) {
      for (let b = a + 1; b < nodes.length; b += 1) {
        const dx = Math.abs(nodes[a].x - nodes[b].x);
        const dy = Math.abs(nodes[a].y - nodes[b].y);
        assert.ok(Math.hypot(dx, dy) > 40, `nodes ${nodes[a].key} and ${nodes[b].key} overlap`);
      }
    }
  }
});

test('a rotation keeps every node x and changes only depth', () => {
  const root = balanced([1, 2, 3, 4, 5, 6, 7]);
  const before = new Map(shape(root).nodes.map((node) => [node.key, node.x]));
  for (const rotated of [rotateLeft(root), rotateRight(root), rotateLeft(rotateRight(root))]) {
    const after = shape(rotated).nodes;
    assert.deepEqual(
      after.map((node) => node.key).sort(),
      [...before.keys()].sort(),
      'no node appears or disappears',
    );
    for (const node of after) assert.equal(node.x, before.get(node.key), `${node.key} keeps its x`);
  }
});

test('a 31-node tree and a 31-node chain stay inside the viewBox', () => {
  for (const root of [
    balanced(Array.from({ length: 31 }, (_, index) => index + 1)),
    chain(Array.from({ length: 31 }, (_, index) => index + 1)),
  ]) {
    const layout = layoutTree(root, { keyOf: (at) => String(at.value) });
    assert.equal(layout.nodes.length, 31);
    assert.equal(layout.links.length, 30);
    for (const node of layout.nodes) {
      assert.ok(node.x >= 0 && node.x <= layout.width);
      assert.ok(node.y >= 0 && node.y <= layout.height);
    }
  }
});

test('the layout is deterministic and does not depend on the caller', () => {
  const root = bst([8, 3, 10, 1, 6, 9, 14]);
  assert.deepEqual(shape(root), shape(root));
  const withIds = makeNode(2, 7);
  withIds.left = makeNode(1, 3);
  withIds.right = makeNode(3, 9);
  const layout = layoutTree(withIds);
  assert.deepEqual(layout.nodes.map((node) => node.key), [3, 7, 9]);
});

/* --- Pure helpers --------------------------------------------------------- */

test('height and balance factor use node counts', () => {
  assert.equal(height(null), 0);
  assert.equal(height(makeNode(1)), 1);
  assert.equal(height(balanced([1, 2, 3])), 2);
  assert.equal(height(balanced([1, 2, 3, 4, 5, 6, 7])), 3);
  assert.equal(balanceFactor(balanced([1, 2, 3])), 0);
  assert.equal(balanceFactor(chain([1, 2, 3])), -2);
  const leftChain = makeNode(3);
  leftChain.left = chain([2, 1]);
  assert.equal(balanceFactor(leftChain), 2);
});

test('rotations move pointers without touching the original tree', () => {
  const root = makeNode(10, 1);
  root.left = makeNode(5, 2);
  root.right = makeNode(15, 3);
  root.right.right = makeNode(20, 4);

  const left = rotateLeft(root);
  assert.equal(left.id, 3);
  assert.equal(left.value, 15);
  assert.equal(left.left.id, 1);
  assert.equal(left.left.right, null);
  assert.equal(left.right.id, 4);
  assert.equal(left.left.left.id, 2);
  assert.equal(root.right.id, 3, 'the original subtree is untouched');
  assert.equal(root.right.left, null);

  const right = rotateRight(root);
  assert.equal(right.id, 2);
  assert.equal(right.right.id, 1);
  assert.equal(root.left.right, null);

  const leaf = makeNode(1);
  assert.equal(rotateLeft(leaf), leaf, 'a missing right child leaves the node alone');
  assert.equal(rotateRight(null), null);
});

test('walks and successor answer in search order', () => {
  const root = bst([50, 30, 70, 20, 40, 60, 80, 35, 45, 65]);
  assert.deepEqual(inorder(root).map((node) => node.value), [20, 30, 35, 40, 45, 50, 60, 65, 70, 80]);
  assert.equal(minNode(root).value, 20);
  assert.equal(maxNode(root).value, 80);
  assert.equal(minNode(null), null);
  assert.equal(maxNode(null), null);

  assert.equal(inorderSuccessor(root, 50).value, 60);
  assert.equal(inorderSuccessor(root, 45).value, 50);
  assert.equal(inorderSuccessor(root, 30).value, 35);
  assert.equal(inorderSuccessor(root, 80), null);
  assert.equal(inorderSuccessor(null, 1), null);
});

test('ids are made on request and the next counter is deterministic', () => {
  const noIds = bst([2, 1, 3]);
  assert.equal(maxNodeId(noIds), 0);

  const root = bst([2, 1, 3]);
  root.id = 4;
  root.left.id = 2;
  root.right.id = 7;
  assert.equal(maxNodeId(root), 7);
  assert.equal(maxNodeId(null), 0);

  const once = makeNode(9, 1);
  const again = makeNode(9, 1);
  assert.deepEqual(once, again);
  assert.equal(once.id, 1);
  assert.equal(makeNode(9).id, undefined);
});

test('the invariant checker names order, duplicate, id, height and balance faults', () => {
  const good = bst([2, 1, 3]);
  assert.deepEqual(checkInvariants(good), []);

  const outOfOrder = makeNode(2);
  outOfOrder.left = makeNode(5);
  assert.ok(checkInvariants(outOfOrder).some((entry) => entry.kind === 'order'));

  const duplicate = makeNode(2);
  duplicate.left = makeNode(2);
  assert.ok(checkInvariants(duplicate).some((entry) => entry.kind === 'duplicate'));
  assert.ok(checkInvariants(duplicate).some((entry) => entry.kind === 'order'));

  const twice = makeNode(2, 1);
  twice.left = makeNode(1, 1);
  assert.ok(checkInvariants(twice).some((entry) => entry.kind === 'id'));

  const balancedAvl = makeNode(2, 1);
  balancedAvl.height = 2;
  balancedAvl.left = makeNode(1, 2);
  balancedAvl.left.height = 1;
  balancedAvl.right = makeNode(3, 3);
  balancedAvl.right.height = 1;
  assert.deepEqual(checkInvariants(balancedAvl, { avl: true }), []);
  assert.deepEqual(checkInvariants(balancedAvl), [], 'stored heights are not checked unless asked');

  balancedAvl.height = 3;
  assert.deepEqual(checkInvariants(balancedAvl, { avl: true }).map((entry) => entry.kind), ['height']);

  const unbalanced = chain([1, 2, 3]);
  unbalanced.height = 3;
  unbalanced.right.height = 2;
  unbalanced.right.right.height = 1;
  const kinds = checkInvariants(unbalanced, { avl: true }).map((entry) => entry.kind);
  assert.ok(kinds.includes('balance'));
});

/* The tree engine shared by the binary search tree, AVL and Splay labs.
 *
 * Everything here is pure. The operation models call these helpers and
 * snapshot the result in a frame; the drawing reads the same layout output, so
 * a drawn position cannot disagree with the state it came from.
 *
 * Node identity: a node may carry an `id`. Ids are allocated by the operation
 * model from a counter in state (never random or time-based), and they survive
 * rotations, so the view can glide a node from its old position to its new
 * one instead of redrawing it as a different node. The plain BST predates ids
 * and keeps working: when a node has no id, its value is the key.
 */

const NODE_GAP = 64;
const MIN_WIDTH = 280;
const SIDE_PAD = 40;
const TOP_PAD = 38;
const ROW_GAP = 76;
const BOTTOM_PAD = 24;

/** A fresh leaf. `id` is optional so the plain BST can keep using values. */
export function makeNode(value, id) {
  const node = { value, left: null, right: null };
  if (id !== undefined) node.id = id;
  return node;
}

/** The largest numeric node id in a tree, or 0 when there are none. A
 *  deterministic counter starts from this + 1 after a dataset load. */
export function maxNodeId(root) {
  let max = 0;
  const walk = (at) => {
    if (!at) return;
    if (typeof at.id === 'number' && at.id > max) max = at.id;
    walk(at.left);
    walk(at.right);
  };
  walk(root);
  return max;
}

/** Number of nodes, not edges: a leaf has height 1, an empty tree 0. */
export function height(node) {
  if (!node) return 0;
  return 1 + Math.max(height(node.left), height(node.right));
}

/** balanceFactor = height(left) - height(right). Positive means left-heavy. */
export function balanceFactor(node) {
  if (!node) return 0;
  return height(node.left) - height(node.right);
}

/**
 * Rotate left around `node`: its right child becomes the subtree root.
 *
 * Pure: the returned nodes are new objects, so a caller can snapshot the tree
 * before and after without an inverse operation. Extra fields (id, stored
 * height) are copied; the caller recomputes any stored height afterwards.
 */
export function rotateLeft(node) {
  if (!node || !node.right) return node;
  const pivot = node.right;
  return { ...pivot, left: { ...node, right: pivot.left } };
}

/** Rotate right around `node`: its left child becomes the subtree root. */
export function rotateRight(node) {
  if (!node || !node.left) return node;
  const pivot = node.left;
  return { ...pivot, right: { ...node, left: pivot.right } };
}

/** In-order walk. Rotations preserve this sequence, which is why a node's
 *  drawn x position can stay put through a rotation. */
export function inorder(root) {
  const nodes = [];
  const walk = (at) => {
    if (!at) return;
    walk(at.left);
    nodes.push(at);
    walk(at.right);
  };
  walk(root);
  return nodes;
}

/** The smallest node in a subtree (the leftmost one). */
export function minNode(root) {
  let at = root;
  if (!at) return null;
  while (at.left) at = at.left;
  return at;
}

/** The largest node in a subtree (the rightmost one). */
export function maxNode(root) {
  let at = root;
  if (!at) return null;
  while (at.right) at = at.right;
  return at;
}

/**
 * The node with the smallest value greater than `value`, or null.
 *
 * This is the in-order successor: where a two-children delete copies a key
 * from. It uses the search order rather than a full walk.
 */
export function inorderSuccessor(root, value) {
  let at = root;
  let best = null;
  while (at) {
    if (at.value > value) {
      best = at;
      at = at.left;
    } else {
      at = at.right;
    }
  }
  return best;
}

/**
 * Structural checks, as a list of violations rather than a boolean, so a
 * failing test names what is wrong.
 *
 * Always checked: search order and duplicate values; duplicate ids when nodes
 * carry ids. With `avl: true` it also checks every stored `height` against the
 * real one and refuses any |balance factor| > 1.
 */
export function checkInvariants(root, { avl = false } = {}) {
  const violations = [];
  const values = new Set();
  const ids = new Set();

  const walk = (at, low, high) => {
    if (!at) return 0;
    if (at.value <= low || at.value >= high) {
      violations.push({
        kind: 'order',
        key: at.value,
        message: `${at.value} is not between ${low ?? '−∞'} and ${high ?? '∞'} in search order.`,
      });
    }
    if (values.has(at.value)) {
      violations.push({ kind: 'duplicate', key: at.value, message: `${at.value} appears more than once.` });
    }
    values.add(at.value);
    if (at.id !== undefined) {
      if (ids.has(at.id)) {
        violations.push({ kind: 'id', key: at.value, message: `Node id ${at.id} is used twice.` });
      }
      ids.add(at.id);
    }

    const left = walk(at.left, low, at.value);
    const right = walk(at.right, at.value, high);
    const realHeight = 1 + Math.max(left, right);

    if (avl) {
      if (typeof at.height === 'number' && at.height !== realHeight) {
        violations.push({
          kind: 'height',
          key: at.value,
          message: `${at.value} stores height ${at.height} but its subtree is ${realHeight} high.`,
        });
      }
      if (Math.abs(left - right) > 1) {
        violations.push({
          kind: 'balance',
          key: at.value,
          message: `${at.value} has balance factor ${left - right}.`,
        });
      }
    }
    return realHeight;
  };

  walk(root, -Infinity, Infinity);
  return violations;
}

const defaultKey = (at) => (at.id === undefined ? String(at.value) : at.id);

/**
 * One deterministic layout for every tree.
 *
 * x is the node's in-order rank, y is its depth. Both are pure functions of
 * the shape, so replaying a state draws the same picture, and a rotation
 * leaves every x untouched (rotations preserve in-order) while nodes glide
 * only vertically. Unchanged nodes keep their coordinates.
 *
 * Consecutive in-order nodes can never share a depth, so nodes in one row are
 * at least two ranks apart; the geometry below leaves them well clear of each
 * other. A tall tree scales down inside the viewBox, exactly like the BST
 * did, so a 31-node chain needs no scrolling.
 *
 * `keyOf` is how a node is named in the output and in the marks: AVL and Splay
 * use the stable id, the plain BST keeps its value.
 */
export function layoutTree(root, { keyOf = defaultKey } = {}) {
  const raw = [];
  let depth = 0;
  const walk = (at, level, parent) => {
    if (!at) return;
    depth = Math.max(depth, level);
    walk(at.left, level + 1, at);
    raw.push({ key: keyOf(at), node: at, rank: raw.length, level, parent });
    walk(at.right, level + 1, at);
  };
  walk(root, 0, null);

  const count = raw.length;
  const width = Math.max(MIN_WIDTH, count * NODE_GAP);
  const treeHeight = (depth + 1) * ROW_GAP + BOTTOM_PAD;
  const xOf = (rank) =>
    count === 1 ? width / 2 : SIDE_PAD + (rank * (width - SIDE_PAD * 2)) / (count - 1);
  const yOf = (level) => TOP_PAD + level * ROW_GAP;

  const entries = raw.map((entry) => ({
    key: entry.key,
    node: entry.node,
    rank: entry.rank,
    depth: entry.level,
    x: xOf(entry.rank),
    y: yOf(entry.level),
  }));
  const byNode = new Map(raw.map((entry, index) => [entry.node, entries[index]]));
  const links = raw
    .filter((entry) => entry.parent)
    .map((entry) => {
      const from = byNode.get(entry.parent);
      const to = byNode.get(entry.node);
      return { key: `${from.key}-${entry.key}`, from, to };
    });

  return { nodes: entries, links, depth, width, height: treeHeight };
}

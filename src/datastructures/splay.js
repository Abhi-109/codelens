/* Splay tree operations.
 *
 * A splay tree has no stored balance: the shape is whatever the last access
 * left behind. Every operation is therefore a story in two parts — the search
 * descent, then the rotations that lift the accessed node (or, on a miss, the
 * last node visited) to the root.
 *
 * The three splay steps are taught as they happen: `zig` when the node's
 * parent is the root, `zig-zig` when node and parent lean the same way (the
 * parent rotates first, then the node), and `zig-zag` when they lean opposite
 * ways (the node rotates twice). Each rotation is its own frame with a
 * before tree, the role ids, the rotation count and the levels still to climb,
 * so the countdown is recorded rather than inferred.
 *
 * Ids come from `state.nextId` and survive rotations, which lets the view glide
 * a node through its ascent.
 */

import { clone, frame } from './frames.js';
import { makeNode, maxNodeId, rotateLeft, rotateRight } from './tree.js';

/** The chain root → … → value, stopping at the first match. A miss returns the
 *  whole search path, so its last node is the one to splay. */
function pathTo(root, value) {
  const chain = [];
  let at = root;
  while (at) {
    chain.push(at);
    if (value === at.value) break;
    at = value < at.value ? at.left : at.right;
  }
  return chain;
}

function countNodes(root) {
  if (!root) return 0;
  return 1 + countNodes(root.left) + countNodes(root.right);
}

/** Rotate at the node holding `value`, keeping the rest of the tree in place. */
function rotateAtValue(root, value, kind) {
  if (!root) return null;
  if (root.value === value) return kind === 'left' ? rotateLeft(root) : rotateRight(root);
  const node = { ...root };
  if (value < root.value) node.left = rotateAtValue(root.left, value, kind);
  else node.right = rotateAtValue(root.right, value, kind);
  return node;
}

const plural = (count) => (count === 1 ? 'level' : 'levels');
const leftToGo = (remaining) =>
  remaining > 0 ? `${remaining} ${plural(remaining)} to go.` : 'Now at the root.';

/**
 * Lift `targetValue` to the root, recording one frame per rotation.
 *
 * `rotations` carries a count in from earlier frames (an insert starts at 0).
 * The returned tree is new; callers snapshot it afterwards.
 */
function splayToRoot(root, targetValue, { frames, pathIds, nextId, rotations = 0, lead = '' }) {
  let tree = root;
  let total = rotations;

  while (tree.value !== targetValue) {
    const chain = pathTo(tree, targetValue);
    if (chain.length < 2) break;
    const node = chain[chain.length - 1];
    const parent = chain[chain.length - 2];
    const grand = chain.length > 2 ? chain[chain.length - 3] : null;
    const depth = chain.length - 1;
    const zig = !grand;
    const sameSide = grand
      ? (node.value < parent.value) === (parent.value < grand.value)
      : false;
    const caseName = zig ? 'zig' : sameSide ? 'zig-zig' : 'zig-zag';
    const roles = { z: node.id, y: parent.id, ...(grand ? { x: grand.id } : {}) };

    // zig-zig rotates the grandparent first (the parent moves up), then the
    // parent. zig-zag rotates the parent first, then the grandparent.
    const pivots = zig ? [parent] : sameSide ? [grand, parent] : [parent, grand];

    for (let step = 0; step < pivots.length; step += 1) {
      const pivot = pivots[step];
      const child = sameSide && step === 0 ? parent : node;
      const kind = child.value < pivot.value ? 'right' : 'left';
      const pivotChain = pathTo(tree, pivot.value);
      const from = pivotChain.length > 1 ? pivotChain[pivotChain.length - 2].id : null;
      const before = clone(tree);
      tree = rotateAtValue(tree, pivot.value, kind);
      total += 1;
      const atDepth = depth - step;
      const remaining = Math.max(0, atDepth - 1);
      const prefix = zig
        ? `Zig: rotate ${kind} at ${pivot.value}.`
        : sameSide
          ? step === 0
            ? `Zig-zig: the parent rotates first, ${kind} at ${pivot.value}.`
            : `Then rotate ${kind} at ${pivot.value} to finish the zig-zig.`
          : step === 0
            ? `Zig-zag: rotate ${kind} at ${pivot.value}.`
            : `Then rotate ${kind} at ${pivot.value} to finish the zig-zag.`;
      frames.push(
        frame(
          { root: tree, nextId },
          `${lead}${prefix} ${leftToGo(remaining)}`,
          { z: [node.id], y: [parent.id], x: grand ? [grand.id] : [] },
          {
            phase: 'rotate',
            splay: caseName,
            case: caseName,
            roles,
            rotation: { kind, pivot: pivot.id, from, to: child.id },
            node: node.id,
            depth: atDepth,
            remaining,
            rotations: total,
            path: pathIds,
            before,
          },
        ),
      );
    }
  }

  return { root: tree, rotations: total };
}

/**
 * Search for a value and splay the hit — or the last node visited on a miss —
 * to the root.
 */
export function findFrames(state, input) {
  const value = Number(input?.value);
  if (!Number.isFinite(value)) return { error: 'Type a number first.' };

  const root = state?.root ? clone(state.root) : null;
  const nextId = Number.isInteger(state?.nextId) ? state.nextId : maxNodeId(root) + 1;
  const frames = [];

  if (!root) {
    frames.push(
      frame(
        { root, nextId },
        `The tree is empty; ${value} is not here.`,
        {},
        { phase: 'done', found: false, value, nodeCount: 0, rotations: 0 },
      ),
    );
    return { state: { root, nextId }, frames };
  }

  const trail = [];
  let at = root;
  while (at) {
    trail.push(at);
    const direction = value === at.value ? 'found it' : value < at.value ? 'go left' : 'go right';
    frames.push(
      frame(
        { root, nextId },
        `Compare ${value} with ${at.value}: ${direction}.`,
        { compare: [at.id] },
        {
          phase: 'compare',
          node: at.id,
          value,
          depth: trail.length - 1,
          path: trail.map((node) => node.id),
        },
      ),
    );
    if (value === at.value) break;
    at = value < at.value ? at.left : at.right;
  }

  const found = Boolean(at && at.value === value);
  const lifted = trail[trail.length - 1];
  const pathIds = trail.map((node) => node.id);

  frames.push(
    frame(
      { root, nextId },
      found
        ? `Found ${value}. Splay it to the root.`
        : `${value} is not in the tree. Splay the last node visited, ${lifted.value}, to the root.`,
      found ? { found: [lifted.id] } : { compare: [lifted.id] },
      {
        phase: found ? 'found' : 'miss',
        node: lifted.id,
        value,
        depth: trail.length - 1,
        path: pathIds,
      },
    ),
  );

  const splayed = splayToRoot(root, lifted.value, {
    frames,
    pathIds,
    nextId,
    lead: found ? '' : 'Miss: ',
  });

  frames.push(
    frame(
      { root: splayed.root, nextId },
      found
        ? `Found ${value}. It is now the root after ${splayed.rotations} rotation${splayed.rotations === 1 ? '' : 's'}. ${countNodes(splayed.root)} nodes.`
        : `${value} is not in the tree. ${lifted.value} is now the root after ${splayed.rotations} rotation${splayed.rotations === 1 ? '' : 's'}. ${countNodes(splayed.root)} nodes.`,
      found ? { found: [lifted.id] } : {},
      {
        phase: 'done',
        found,
        node: lifted.id,
        value,
        rotations: splayed.rotations,
        nodeCount: countNodes(splayed.root),
        depth: 0,
        path: pathIds,
      },
    ),
  );

  return { state: { root: splayed.root, nextId }, frames };
}

/**
 * Insert one value, then splay it to the root. A duplicate is refused before
 * anything is attached, so the tree is untouched and no id is consumed.
 */
export function insertFrames(state, input) {
  const value = Number(input?.value);
  if (!Number.isFinite(value)) return { error: 'Type a number first.' };

  const root = state?.root ? clone(state.root) : null;
  let nextId = Number.isInteger(state?.nextId) ? state.nextId : maxNodeId(root) + 1;
  const frames = [];

  if (!root) {
    const only = makeNode(value, nextId);
    nextId += 1;
    frames.push(
      frame(
        { root: only, nextId },
        `Insert ${value} as the root. 1 node, 0 rotations.`,
        { inserted: [only.id] },
        {
          phase: 'done',
          inserted: true,
          node: only.id,
          value,
          nodeCount: 1,
          rotations: 0,
          depth: 0,
          path: [only.id],
        },
      ),
    );
    return { state: { root: only, nextId }, frames };
  }

  const trail = [];
  let at = root;
  while (at) {
    trail.push(at);
    frames.push(
      frame(
        { root, nextId },
        `Compare ${value} with ${at.value}: ${value === at.value ? 'found it' : value < at.value ? 'go left' : 'go right'}.`,
        { compare: [at.id] },
        {
          phase: 'compare',
          node: at.id,
          value,
          depth: trail.length - 1,
          path: trail.map((node) => node.id),
        },
      ),
    );
    if (value === at.value) {
      frames.push(
        frame(
          { root, nextId },
          `${value} is already in the tree; a splay tree keeps one copy.`,
          { found: [at.id] },
          {
            phase: 'done',
            duplicate: true,
            node: at.id,
            value,
            nodeCount: countNodes(root),
            rotations: 0,
            path: trail.map((node) => node.id),
          },
        ),
      );
      return { state: { root, nextId }, frames };
    }
    const next = value < at.value ? at.left : at.right;
    if (!next) break;
    at = next;
  }

  const parent = trail[trail.length - 1];
  const leaf = makeNode(value, nextId);
  nextId += 1;
  if (value < parent.value) parent.left = leaf;
  else parent.right = leaf;
  const pathIds = [...trail.map((node) => node.id), leaf.id];

  frames.push(
    frame(
      { root, nextId },
      `Insert ${value} as a new leaf under ${parent.value}, then splay it to the root.`,
      { inserted: [leaf.id] },
      {
        phase: 'insert',
        inserted: true,
        node: leaf.id,
        value,
        nodeCount: countNodes(root),
        depth: trail.length,
        path: pathIds,
      },
    ),
  );

  const splayed = splayToRoot(root, value, { frames, pathIds, nextId });
  frames.push(
    frame(
      { root: splayed.root, nextId },
      `Inserted ${value}. It is now the root after ${splayed.rotations} rotation${splayed.rotations === 1 ? '' : 's'}. ${countNodes(splayed.root)} nodes.`,
      { inserted: [leaf.id] },
      {
        phase: 'done',
        inserted: true,
        node: leaf.id,
        value,
        nodeCount: countNodes(splayed.root),
        rotations: splayed.rotations,
        depth: 0,
        path: pathIds,
      },
    ),
  );

  return { state: { root: splayed.root, nextId }, frames };
}

export function splayFrames(state, op, input) {
  if (op === 'find') return findFrames(state, input);
  if (op === 'insert') return insertFrames(state, input);
  return { error: `Unsupported Splay operation: ${op}.` };
}

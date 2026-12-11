/* AVL tree operations.
 *
 * One insertion is a story, not a result: the descent frames say which way and
 * why, the walk-up frames show the real stored height and balance factor of
 * every ancestor, and a rotation is drawn as a before frame and an after
 * frame. A double rotation is two rotations, each with its own pair.
 *
 * Heights and balance factors live on the nodes and are recomputed here, so
 * the sentence, the badges and the drawing all read the same numbers. Node ids
 * come from `state.nextId`, so the view can follow a node through a rotation.
 *
 * The rotation helpers are pure, which is why a "before" tree can be stored in
 * the frame's detail without an inverse operation.
 */

import { clone, frame } from './frames.js';
import {
  balanceFactor,
  inorder,
  makeNode,
  maxNodeId,
  rotateLeft,
  rotateRight,
} from './tree.js';

/** Recompute every stored height bottom-up. Called after a rotation, where a
 *  pure helper returns new nodes and the old heights are no longer valid. */
export function refreshHeights(root) {
  if (!root) return 0;
  const height = 1 + Math.max(refreshHeights(root.left), refreshHeights(root.right));
  root.height = height;
  return height;
}

const storedHeight = (node) => (node ? node.height ?? 0 : 0);

const caseSentence = (z, y, x, name, bf) => {
  const unbalanced = `${z.value} is unbalanced (balance factor ${bf}).`;
  if (name === 'LL') {
    return `${unbalanced} Its left child ${y.value} is the heavy side and ${x.value} is on the outside, so this is LL. Rotate right at ${z.value}: ${y.value} moves up and ${z.value} becomes its right child.`;
  }
  if (name === 'RR') {
    return `${unbalanced} Its right child ${y.value} is the heavy side and ${x.value} is on the outside, so this is RR. Rotate left at ${z.value}: ${y.value} moves up and ${z.value} becomes its left child.`;
  }
  if (name === 'LR') {
    return `${unbalanced} Its left child ${y.value} is the heavy side, but ${x.value} is on the inside, so this is LR. Rotate left at ${y.value} first, then right at ${z.value}.`;
  }
  return `${unbalanced} Its right child ${y.value} is the heavy side, but ${x.value} is on the inside, so this is RL. Rotate right at ${y.value} first, then left at ${z.value}.`;
};

/**
 * Insert one value and record the full AVL story.
 *
 * Returns `{ state, frames }`, or `{ error }` for input that is not a number.
 * A duplicate is not inserted and leaves the state exactly as it was; it gets
 * a `found` frame instead of mutating anything.
 */
export function insertFrames(state, input) {
  const value = Number(input?.value);
  if (!Number.isFinite(value)) return { error: 'Type a number first.' };

  let root = state?.root ? clone(state.root) : null;
  let nextId = Number.isInteger(state?.nextId) ? state.nextId : maxNodeId(root) + 1;
  let rotations = 0;
  const frames = [];
  const trail = [];

  const snapshot = () => ({ state: { root, nextId }, frames });
  const trailIds = () => trail.map((node) => node.id);

  const makeLeaf = () => {
    const leaf = { ...makeNode(value, nextId), height: 1 };
    nextId += 1;
    return leaf;
  };

  if (!root) {
    const only = makeLeaf();
    root = only;
    frames.push(
      frame(
        { root, nextId },
        `Insert ${value} as the root. Balanced. 1 node, height 1.`,
        { inserted: [only.id] },
        {
          phase: 'done',
          node: only.id,
          nodeCount: 1,
          height: 1,
          balance: 0,
          path: [only.id],
          rotations: 0,
        },
      ),
    );
    return snapshot();
  }

  let current = root;
  while (current) {
    trail.push(current);
    if (value === current.value) {
      frames.push(
        frame(
          { root, nextId },
          `${value} is already in the tree; an AVL tree keeps one copy.`,
          { compare: [current.id], found: [current.id] },
          {
            phase: 'done',
            duplicate: true,
            node: current.id,
            value,
            path: trail.map((node) => node.id),
          },
        ),
      );
      return { state: { root, nextId }, frames };
    }
    frames.push(
      frame(
        { root, nextId },
        `Compare ${value} with ${current.value}: ${value < current.value ? 'go left' : 'go right'}.`,
        { compare: [current.id] },
        {
          phase: 'find',
          node: current.id,
          value: current.value,
          path: trail.map((node) => node.id),
        },
      ),
    );
    if (value < current.value) {
      if (!current.left) break;
      current = current.left;
    } else {
      if (!current.right) break;
      current = current.right;
    }
  }

  const parent = trail[trail.length - 1];
  const inserted = makeLeaf();
  if (value < parent.value) parent.left = inserted;
  else parent.right = inserted;
  // The insertion frame must already be a valid AVL tree, so bring the stored
  // ancestor heights up to date before it is snapshotted. The walk-up below
  // then narrates those same numbers one ancestor at a time.
  for (let index = trail.length - 1; index >= 0; index -= 1) {
    const at = trail[index];
    at.height = 1 + Math.max(storedHeight(at.left), storedHeight(at.right));
  }

  frames.push(
    frame(
      { root, nextId },
      `Insert ${value} as a new leaf under ${parent.value}. Its height is 1 and its balance factor is 0.`,
      { inserted: [inserted.id] },
      {
        phase: 'walk-up',
        node: inserted.id,
        value: inserted.value,
        height: 1,
        balance: 0,
        path: [...trail.map((node) => node.id), inserted.id],
      },
    ),
  );

  function attach(index, next) {
    if (index === 0) {
      root = next;
      trail[0] = next;
      return;
    }
    const up = trail[index - 1];
    if (up.left === trail[index]) up.left = next;
    else up.right = next;
    trail[index] = next;
  }

  function rotateAt(index, kind, caseName, roles, note, before) {
    const at = trail[index];
    const from = index > 0 ? trail[index - 1].id : null;
    const next = kind === 'left' ? rotateLeft(at) : rotateRight(at);
    attach(index, next);
    refreshHeights(root);
    rotations += 1;
    frames.push(
      frame(
        { root, nextId },
        note,
        { z: [roles.z], y: [roles.y], x: [roles.x] },
        {
          phase: 'rotate',
          case: caseName,
          roles,
          rotation: { kind, pivot: at.id, from, to: next.id },
          node: at.id,
          height: next.height,
          balance: balanceFactor(next),
          path: trailIds(),
          before,
        },
      ),
    );
  }

  function rebalance(index) {
    const z = trail[index];
    const bf = storedHeight(z.left) - storedHeight(z.right);
    const leftHeavy = bf > 0;
    const y = leftHeavy ? z.left : z.right;
    const yBalance = storedHeight(y.left) - storedHeight(y.right);
    const outer = leftHeavy ? yBalance >= 0 : yBalance <= 0;
    const x = leftHeavy ? (outer ? y.left : y.right) : outer ? y.right : y.left;
    const caseName = leftHeavy ? (outer ? 'LL' : 'LR') : outer ? 'RR' : 'RL';
    const roles = { z: z.id, y: y.id, x: x.id };
    const before = clone(root);
    // The case frame announces the first pointer change that will happen, so a
    // double rotation points at the child first, not at z.
    const firstKind = leftHeavy ? 'left' : 'right';
    const firstRotation = outer
      ? {
          kind: leftHeavy ? 'right' : 'left',
          pivot: z.id,
          from: index > 0 ? trail[index - 1].id : null,
          to: y.id,
        }
      : { kind: firstKind, pivot: y.id, from: z.id, to: x.id };

    frames.push(
      frame(
        { root, nextId },
        caseSentence(z, y, x, caseName, bf),
        { z: [z.id], y: [y.id], x: [x.id] },
        {
          phase: 'rotate',
          case: caseName,
          roles,
          rotation: firstRotation,
          node: z.id,
          height: z.height,
          balance: bf,
          path: trailIds(),
        },
      ),
    );

    if (outer) {
      const note = leftHeavy
        ? `After the right rotation at ${z.value}: ${y.value} is the subtree root and ${z.value} its right child.`
        : `After the left rotation at ${z.value}: ${y.value} is the subtree root and ${z.value} its left child.`;
      rotateAt(index, leftHeavy ? 'right' : 'left', caseName, roles, note, before);
      return;
    }

    const firstNote = leftHeavy
      ? `After the left rotation at ${y.value}: ${x.value} is the subtree root and ${y.value} its left child.`
      : `After the right rotation at ${y.value}: ${x.value} is the subtree root and ${y.value} its right child.`;
    rotateAt(index + 1, leftHeavy ? 'left' : 'right', caseName, roles, firstNote, before);

    // The second turn of a double rotation is its own visible rotation: it
    // gets a before frame (the tree after the first turn) as well as an after.
    const secondKind = leftHeavy ? 'right' : 'left';
    const secondBefore = clone(root);
    frames.push(
      frame(
        { root, nextId },
        `Now rotate ${secondKind} at ${z.value}.`,
        { z: [roles.z], y: [roles.y], x: [roles.x] },
        {
          phase: 'rotate',
          case: caseName,
          roles,
          rotation: {
            kind: secondKind,
            pivot: z.id,
            from: index > 0 ? trail[index - 1].id : null,
            to: x.id,
          },
          node: z.id,
          height: z.height,
          balance: storedHeight(z.left) - storedHeight(z.right),
          path: trailIds(),
          before: secondBefore,
        },
      ),
    );
    const secondNote = leftHeavy
      ? `After the right rotation at ${z.value}: ${x.value} is the subtree root and ${z.value} its right child.`
      : `After the left rotation at ${z.value}: ${x.value} is the subtree root and ${z.value} its left child.`;
    rotateAt(index, secondKind, caseName, roles, secondNote, secondBefore);
  }

  for (let index = trail.length - 1; index >= 0; index -= 1) {
    const at = trail[index];
    at.height = 1 + Math.max(storedHeight(at.left), storedHeight(at.right));
    const balance = storedHeight(at.left) - storedHeight(at.right);
    if (Math.abs(balance) <= 1) {
      frames.push(
        frame(
          { root, nextId },
          `Check ${at.value}: height ${at.height}, balance factor ${balance}. Balanced here.`,
          { done: [at.id] },
          {
            phase: 'walk-up',
            node: at.id,
            value: at.value,
            height: at.height,
            balance,
            path: trailIds(),
          },
        ),
      );
      continue;
    }

    frames.push(
      frame(
        { root, nextId },
        `Check ${at.value}: height ${at.height}, balance factor ${balance}. This node is unbalanced.`,
        { active: [at.id] },
        {
          phase: 'walk-up',
          node: at.id,
          value: at.value,
          height: at.height,
          balance,
          path: trailIds(),
        },
      ),
    );
    rebalance(index);
    break;
  }

  const count = inorder(root).length;
  const treeHeight = refreshHeights(root);
  const ending =
    rotations === 0
      ? 'No rotation was needed.'
      : rotations === 1
        ? 'One rotation was enough; an insertion never needs a second.'
        : 'One double rotation (two turns) was enough; an insertion never needs another.';
  frames.push(
    frame(
      { root, nextId },
      `Balanced. ${count} ${count === 1 ? 'node' : 'nodes'}, height ${treeHeight}. ${ending}`,
      { done: [root.id] },
      {
        phase: 'done',
        nodeCount: count,
        height: treeHeight,
        rotations,
        path: trailIds(),
      },
    ),
  );

  return snapshot();
}

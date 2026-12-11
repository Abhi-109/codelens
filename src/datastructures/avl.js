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
 *
 * Deletion is the opposite story: the search finds the node, a leaf or a
 * one-child node is unlinked, and a two-children node is replaced by its
 * in-order successor before that successor's node is removed. The walk-up then
 * starts at the parent of the removed node and continues all the way to the
 * root, because one deletion can unbalance more than one ancestor.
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

function caseSentence(z, y, x, name, bf) {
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
}

/** The delete story of a node whose heavy child is itself balanced. The plain
 *  case sentence still applies; this only explains why one rotation suffices. */
const deleteCaseSentence = (z, y, x, name, bf, yBalance) => {
  const sentence = caseSentence(z, y, x, name, bf);
  if (yBalance === 0) {
    return `${sentence} ${y.value} is balanced on both sides, so a single rotation is enough here.`;
  }
  return sentence;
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

/**
 * Delete one value and record the full AVL story.
 *
 * Returns `{ state, frames }`, or `{ error }` for input that is not a number
 * or an empty tree. A value that is not in the tree is not an error: the story
 * says so and the state is left exactly as it was.
 *
 * The nodes being compared are marked `target`; the in-order successor gets
 * its own `successor` mark. When a successor's key is copied into the target
 * node, the frame carries `detail.ghost = { id, value }` so the view can show
 * the old key fading out instead of silently changing the text.
 */
export function deleteFrames(state, input) {
  const value = Number(input?.value);
  if (!Number.isFinite(value)) return { error: 'Type a number first.' };

  let root = state?.root ? clone(state.root) : null;
  const nextId = Number.isInteger(state?.nextId) ? state.nextId : maxNodeId(root) + 1;
  if (!root) return { error: 'The tree is empty, so there is nothing to delete.' };

  const frames = [];
  let rotations = 0;
  const push = (text, marks, detail) =>
    frames.push(frame({ root, nextId }, text, marks, detail));
  const idsOf = (nodes) => nodes.map((node) => node.id);

  // 1. Search for the value. The trail holds every node visited, target last.
  const trail = [];
  let current = root;
  while (current) {
    trail.push(current);
    if (current.value === value) break;
    push(
      `Compare ${value} with ${current.value}: go ${value < current.value ? 'left' : 'right'}.`,
      { compare: [current.id] },
      { phase: 'find', node: current.id, value: current.value, target: value, path: idsOf(trail) },
    );
    current = value < current.value ? current.left : current.right;
  }

  if (!current) {
    push(`${value} is not in the tree, so nothing is deleted.`, {}, {
      phase: 'done',
      found: false,
      value,
      path: idsOf(trail),
    });
    return { state: { root, nextId }, frames };
  }

  const target = current;
  const parent = trail.length > 1 ? trail[trail.length - 2] : null;

  // 2. Name the shape before touching it, so the next frame is not a surprise.
  if (!target.left && !target.right) {
    push(`${value} is a leaf: delete it and set its parent's pointer to null.`, { target: [target.id] }, {
      phase: 'target',
      kind: 'leaf',
      node: target.id,
      value,
      path: idsOf(trail),
    });
  } else if (!target.left || !target.right) {
    const child = target.left ?? target.right;
    push(
      `${value} has one child (${child.value}), so that child takes its place.`,
      { target: [target.id] },
      { phase: 'target', kind: 'one-child', node: target.id, value, child: child.id, path: idsOf(trail) },
    );
  } else {
    push(
      `${value} has two children, so it cannot simply be unlinked. Its in-order successor will replace its value.`,
      { target: [target.id] },
      { phase: 'target', kind: 'two-children', node: target.id, value, path: idsOf(trail) },
    );
  }

  const detach = (node, above, replacement) => {
    if (!above) {
      root = replacement;
    } else if (above.left === node) {
      above.left = replacement;
    } else {
      above.right = replacement;
    }
  };

  // The climb is the path from the root to the parent of the node that is
  // physically removed. A successor case keeps the target node itself.
  let climb;

  if (target.left && target.right) {
    // 3. Two children: walk right once, then left to the smallest value.
    let successorParent = target;
    let successor = target.right;
    const successorPath = [target, successor];
    push(
      `The successor is the smallest value in the right subtree. Start at ${successor.value}.`,
      { target: [target.id], successor: [successor.id] },
      { phase: 'successor', node: successor.id, value: successor.value, path: idsOf(successorPath) },
    );

    while (successor.left) {
      push(
        `Successor search: ${successor.value} has a left child ${successor.left.value}, which is smaller. Keep going left.`,
        { target: [target.id], successor: [successor.id], compare: [successor.left.id] },
        {
          phase: 'successor',
          node: successor.id,
          value: successor.value,
          next: successor.left.id,
          path: idsOf(successorPath),
        },
      );
      successorParent = successor;
      successor = successor.left;
      successorPath.push(successor);
    }

    push(
      `The in-order successor is ${successor.value}: it has no left child. Copy its value into the node that held ${value}.`,
      { target: [target.id], successor: [successor.id] },
      {
        phase: 'successor',
        found: true,
        node: successor.id,
        value: successor.value,
        target: target.id,
        path: idsOf(successorPath),
      },
    );

    const oldValue = target.value;
    // Announce the copy before making it: the snapshot stays a valid tree (no
    // duplicate key), and the next frame shows both changes at once.
    push(
      `Copy ${successor.value} into the node that held ${oldValue}. Nothing has moved yet; removing the successor's node is the next step.`,
      { target: [target.id], successor: [successor.id] },
      {
        phase: 'copy',
        node: target.id,
        oldValue,
        value: successor.value,
        successor: successor.id,
        path: idsOf([...trail, ...successorPath.slice(1)]),
      },
    );

    target.value = successor.value;
    detach(successor, successorParent, successor.right);
    refreshHeights(root);
    const orphan = successor.right
      ? `its right child ${successor.right.value} takes its place`
      : 'it had no children';
    push(
      `Replace ${oldValue} with ${successor.value} and remove the successor node ${successor.value}: ${orphan}. The tree has ${inorder(root).length} nodes and one copy of each key.`,
      { deleted: [successor.id], active: [successorParent.id] },
      {
        phase: 'delete',
        kind: 'successor',
        node: successor.id,
        value: successor.value,
        oldValue,
        ghost: { id: target.id, value: oldValue },
        nodeCount: inorder(root).length,
        path: idsOf([...trail, ...successorPath.slice(1, -1)]),
      },
    );

    climb = [...trail, ...successorPath.slice(1, -1)];
  } else {
    // 4. No children or one child: unlink the target directly.
    const child = target.left ?? target.right;
    detach(target, parent, child ?? null);
    refreshHeights(root);
    const ending = child
      ? ` its one child ${child.value} takes its place, so the search order is unchanged.`
      : " its parent's pointer becomes null.";
    push(
      `Delete ${child ? `${value}:${ending}` : `the leaf ${value}:${ending}`}`,
      { deleted: [target.id], active: parent ? [parent.id] : child ? [child.id] : [] },
      {
        phase: 'delete',
        kind: child ? 'one-child' : 'leaf',
        node: target.id,
        value,
        nodeCount: inorder(root).length,
        path: idsOf(trail.slice(0, -1)),
      },
    );
    climb = trail.slice(0, -1);
  }

  const climbIds = () => idsOf(climb);

  const replace = (node, above, next) => {
    if (!above) root = next;
    else if (above.left === node) above.left = next;
    else above.right = next;
  };

  /** Apply one rotation and record it. `pivot`'s parent is `above`, or null
   *  when the pivot is the root. Returns the new subtree root. */
  function turn(pivot, above, kind, caseName, roles, note, before) {
    const next = kind === 'left' ? rotateLeft(pivot) : rotateRight(pivot);
    replace(pivot, above, next);
    refreshHeights(root);
    rotations += 1;
    push(note, { z: [roles.z], y: [roles.y], x: [roles.x] }, {
      phase: 'rotate',
      case: caseName,
      roles,
      rotation: { kind, pivot: pivot.id, from: above ? above.id : null, to: next.id },
      after: true,
      node: pivot.id,
      height: next.height,
      balance: balanceFactor(next),
      path: climbIds(),
      before,
    });
    return next;
  }

  function rotateAt(index, kind, caseName, roles, note, before) {
    const at = climb[index];
    const next = turn(
      at,
      index > 0 ? climb[index - 1] : null,
      kind,
      caseName,
      roles,
      note,
      before,
    );
    climb[index] = next;
  }

  function rebalanceAt(index) {
    const z = climb[index];
    const bf = storedHeight(z.left) - storedHeight(z.right);
    const leftHeavy = bf > 0;
    const y = leftHeavy ? z.left : z.right;
    const yBalance = storedHeight(y.left) - storedHeight(y.right);
    const outer = leftHeavy ? yBalance >= 0 : yBalance <= 0;
    const x = leftHeavy ? (outer ? y.left : y.right) : outer ? y.right : y.left;
    const caseName = leftHeavy ? (outer ? 'LL' : 'LR') : outer ? 'RR' : 'RL';
    const roles = { z: z.id, y: y.id, x: x.id };
    const before = clone(root);
    const firstKind = leftHeavy ? 'left' : 'right';
    const firstRotation = outer
      ? {
          kind: leftHeavy ? 'right' : 'left',
          pivot: z.id,
          from: index > 0 ? climb[index - 1].id : null,
          to: y.id,
        }
      : { kind: firstKind, pivot: y.id, from: z.id, to: x.id };

    push(
      deleteCaseSentence(z, y, x, caseName, bf, yBalance),
      { z: [z.id], y: [y.id], x: [x.id] },
      {
        phase: 'rotate',
        case: caseName,
        roles,
        rotation: firstRotation,
        node: z.id,
        height: z.height,
        balance: bf,
        path: climbIds(),
      },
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
    // The heavy child is not necessarily on the search path (a deletion on one
    // side can make the other side heavy), so turn it through z directly
    // instead of assuming the next climb entry is y.
    turn(y, z, leftHeavy ? 'left' : 'right', caseName, roles, firstNote, before);

    const secondKind = leftHeavy ? 'right' : 'left';
    const secondBefore = clone(root);
    push(
      `Now rotate ${secondKind} at ${z.value}.`,
      { z: [roles.z], y: [roles.y], x: [roles.x] },
      {
        phase: 'rotate',
        case: caseName,
        roles,
        rotation: {
          kind: secondKind,
          pivot: z.id,
          from: index > 0 ? climb[index - 1].id : null,
          to: x.id,
        },
        node: z.id,
        height: z.height,
        balance: storedHeight(z.left) - storedHeight(z.right),
        path: climbIds(),
        before: secondBefore,
      },
    );
    const secondNote = leftHeavy
      ? `After the right rotation at ${z.value}: ${x.value} is the subtree root and ${z.value} its right child.`
      : `After the left rotation at ${z.value}: ${x.value} is the subtree root and ${z.value} its left child.`;
    rotateAt(index, secondKind, caseName, roles, secondNote, secondBefore);
  }

  // 5. Walk all the way up. A deletion can shorten a subtree enough to
  //    unbalance more than one ancestor, so unlike insertion this does not stop
  //    at the first rotation.
  for (let index = climb.length - 1; index >= 0; index -= 1) {
    refreshHeights(root);
    const at = climb[index];
    const balance = storedHeight(at.left) - storedHeight(at.right);
    if (Math.abs(balance) <= 1) {
      push(
        `Check ${at.value}: height ${at.height}, balance factor ${balance}. Balanced here.`,
        { done: [at.id] },
        {
          phase: 'walk-up',
          node: at.id,
          value: at.value,
          height: at.height,
          balance,
          path: climbIds(),
        },
      );
      continue;
    }

    push(
      `Check ${at.value}: height ${at.height}, balance factor ${balance}. This node is unbalanced.`,
      { active: [at.id] },
      {
        phase: 'walk-up',
        node: at.id,
        value: at.value,
        height: at.height,
        balance,
        path: climbIds(),
      },
    );
    rebalanceAt(index);
  }

  const count = inorder(root).length;
  const treeHeight = refreshHeights(root);
  if (!root) {
    push('The tree is empty.', {}, {
      phase: 'done',
      nodeCount: 0,
      height: 0,
      rotations,
      path: [],
    });
    return { state: { root, nextId }, frames };
  }

  const ending =
    rotations === 0
      ? 'No rotation was needed.'
      : rotations === 1
        ? 'One rotation restored the balance.'
        : `${rotations} rotations restored the balance; a deletion can need one at each ancestor.`;
  push(
    `Balanced. ${count} ${count === 1 ? 'node' : 'nodes'}, height ${treeHeight}. ${ending}`,
    { done: [root.id] },
    {
      phase: 'done',
      nodeCount: count,
      height: treeHeight,
      rotations,
      path: climbIds(),
    },
  );

  return { state: { root, nextId }, frames };
}

/**
 * Authored datasets for the AVL lab. Each one is a list of insertions played
 * through the same `insertFrames` story, so a preset cannot show a tree the
 * operation model would not build. Loading always starts from an empty tree,
 * so the same dataset gives the same ids and the same frames every time.
 */
export const AVL_PRESETS = {
  balanced: {
    label: 'Balanced 15 nodes',
    values: [50, 25, 75, 12, 37, 62, 87, 6, 18, 31, 43, 56, 68, 81, 93],
  },
  sorted: {
    label: 'Sorted 10 keys (rotates)',
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  zigzag: {
    label: 'Zig-zag (double rotations)',
    values: [50, 70, 30, 10, 20, 90, 80],
  },
};

/** Build a preset from an empty tree, recording every insertion frame. */
export function loadFrames(state, input) {
  const preset = AVL_PRESETS[input?.preset];
  if (!preset) return { error: `Unknown AVL dataset: ${input?.preset}.` };

  let current = { root: null, nextId: 1 };
  const frames = [];
  for (const value of preset.values) {
    const result = insertFrames(current, { value });
    if (result.error) return result;
    frames.push(...result.frames);
    current = result.state;
  }
  return { state: current, frames };
}

/** The operation table `model.js` registers for the AVL lab. */
export function avlFrames(state, op, input) {
  if (op === 'insert') return insertFrames(state, input);
  if (op === 'delete') return deleteFrames(state, input);
  if (op === 'load') return loadFrames(state, input);
  return { error: `Unsupported AVL operation: ${op}.` };
}

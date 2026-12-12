/* A randomised stress test for the Splay model.
 *
 * Hand-picked fixtures can miss a rotation order that only appears after a
 * particular history. This sweep runs thousands of deterministic operations
 * and, after every one, checks the promises the view relies on: search order,
 * unique ids, the expected node count, an accessed key at the root, and a
 * final frame that equals the returned engine state.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFrames, splayFrames } from './splay.js';
import { checkInvariants, inorder } from './tree.js';

/** Deterministic PRNG so a failure is reproducible from its seed. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const valuesOf = (root) => inorder(root).map((node) => node.value);
const countOf = (root) => valuesOf(root).length;

function runSequence(seed, steps, state) {
  const random = mulberry32(seed);
  let current = state;
  const present = new Set(valuesOf(current.root));
  let lastNextId = current.nextId;

  for (let step = 0; step < steps; step += 1) {
    const roll = random();
    const key = 1 + Math.floor(random() * 40);
    const op = roll < 0.4 ? 'insert' : roll < 0.7 ? 'find' : 'delete';
    const wasPresent = present.has(key);
    const result = splayFrames(current, op, { value: key });
    assert.ok(!result.error, `seed ${seed} step ${step}: ${result.error}`);

    if (op === 'insert') {
      if (wasPresent) {
        assert.ok(
          result.frames.some((entry) => entry.detail?.duplicate === true),
          `seed ${seed}: duplicate insert is marked`,
        );
        assert.equal(countOf(result.state.root), present.size);
      } else {
        present.add(key);
        assert.equal(result.state.root.value, key, `seed ${seed}: inserted key is the root`);
        assert.equal(countOf(result.state.root), present.size);
      }
    } else if (op === 'delete') {
      if (wasPresent) {
        present.delete(key);
        assert.equal(countOf(result.state.root), present.size);
        assert.ok(!valuesOf(result.state.root).includes(key), `seed ${seed}: ${key} is gone`);
      } else {
        assert.equal(countOf(result.state.root), present.size);
        assert.ok(result.frames.at(-1).detail.missing, `seed ${seed}: missing delete is marked`);
      }
    } else if (wasPresent) {
      assert.equal(result.state.root.value, key, `seed ${seed}: found key is the root`);
      assert.equal(countOf(result.state.root), present.size);
    }

    assert.deepEqual(checkInvariants(result.state.root), [], `seed ${seed} step ${step} (${op} ${key})`);
    assert.deepEqual(result.frames.at(-1).state, result.state, `seed ${seed}: last frame`);
    assert.ok(result.state.nextId >= lastNextId, `seed ${seed}: the id counter never goes back`);
    lastNextId = result.state.nextId;
    current = result.state;
  }

  return current;
}

test('thousands of operations keep order, count, root and frame promises', () => {
  for (let sequence = 0; sequence < 260; sequence += 1) {
    runSequence(sequence + 1, 24, { root: null, nextId: 1 });
  }
});

test('a random history is deterministic and leaves the input state untouched', () => {
  const start = { root: null, nextId: 1 };
  const backup = JSON.parse(JSON.stringify(start));
  const first = runSequence(77, 30, start);
  assert.deepEqual(start, backup, 'the starting state is not mutated');
  const replay = runSequence(77, 30, backup);
  assert.deepEqual(replay, first, 'the same keys produce the same tree');
});

test('random operations after a seeded dataset stay valid', () => {
  for (const preset of ['zig', 'zigzag', 'zigzig', 'worked']) {
    const seeded = loadFrames({ root: null, nextId: 1 }, { preset });
    assert.ok(!seeded.error);
    runSequence(preset.length * 101, 40, seeded.state);
  }
});

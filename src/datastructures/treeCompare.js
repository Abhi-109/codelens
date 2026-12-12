/* Side-by-side comparison of the two self-balancing trees.
 *
 * Both trees are built here by their own engines from the same insertion
 * sequence. Nothing about the shapes is hand-drawn: `buildCompare` calls the
 * real `insertFrames` for the type and keeps the engine's final state. The
 * facts next to each pane are measurements of that state (count, height,
 * root) plus the rotation frames the engine actually recorded, so the two
 * panes can never disagree with what either lab would show for the sequence.
 */

import { AVL_PRESETS, insertFrames as avlInsert } from './avl.js';
import { SPLAY_PRESETS, insertFrames as splayInsert } from './splay.js';
import { inorder } from './tree.js';

export const COMPARE_TYPES = ['avl', 'splay'];

/** With no dataset in the URL, each page compares its own default sequence. */
export const DEFAULT_COMPARE_PRESET = { avl: 'zigzag', splay: 'worked' };

/** The height of the drawn tree, walked from the root. Stored AVL heights are
 *  bookkeeping; this measures the shape that is actually on screen. */
export function treeHeight(root) {
  if (!root) return 0;
  return 1 + Math.max(treeHeight(root.left), treeHeight(root.right));
}

/** Build one tree from `values` and measure it. */
export function buildCompare(type, values) {
  if (!COMPARE_TYPES.includes(type)) return { error: `Unknown tree type: ${type}.` };
  if (!Array.isArray(values) || values.length === 0) {
    return { error: 'A comparison needs at least one value.' };
  }
  const numbers = values.map(Number);
  if (numbers.some((value) => !Number.isFinite(value))) {
    return { error: 'A comparison needs numeric values.' };
  }

  const insert = type === 'avl' ? avlInsert : splayInsert;
  let state = { root: null, nextId: 1 };
  let rotations = 0;
  for (const value of numbers) {
    const result = insert(state, { value });
    if (result.error) return { error: result.error };
    state = result.state;
    rotations += result.frames.filter((entry) => entry.detail?.phase === 'rotate').length;
  }

  const nodes = inorder(state.root);
  return {
    type,
    state,
    keys: nodes.map((node) => node.value),
    facts: {
      count: nodes.length,
      height: treeHeight(state.root),
      root: state.root?.value ?? null,
      rotations,
    },
  };
}

/** The two trees for one sequence, or the first engine's refusal. */
export function comparePair(values) {
  const avl = buildCompare('avl', values);
  if (avl.error) return { error: avl.error };
  const splay = buildCompare('splay', values);
  if (splay.error) return { error: splay.error };
  return { values: [...values], avl, splay };
}

const TREE_NAMES = { avl: 'AVL', splay: 'Splay' };
const GUESS_NAMES = { avl: 'AVL', splay: 'Splay', draw: 'the same height' };

/** Which tree ended up shorter, from the measured heights only: `avl`, `splay`,
 *  `draw`, or `null` when the comparison is incomplete. */
export function compareShorter(comparison) {
  const avl = comparison?.avl?.facts?.height;
  const splay = comparison?.splay?.facts?.height;
  if (!Number.isFinite(avl) || !Number.isFinite(splay)) return null;
  if (avl === splay) return 'draw';
  return avl < splay ? 'avl' : 'splay';
}

/** Score a guess against the measured result. */
export function predictionVerdict(comparison, guess) {
  const shorter = compareShorter(comparison);
  if (!shorter) return { error: 'A comparison needs both trees.' };
  if (!Object.prototype.hasOwnProperty.call(GUESS_NAMES, guess)) {
    return { error: `Unknown prediction: ${guess}.` };
  }
  return { shorter, correct: shorter === guess };
}

/** The visible verdict line. It always states the measured result, whether or
 *  not the guess matched, and never guesses a tree that is not in the panel. */
export function compareVerdictText(comparison, guess) {
  const verdict = predictionVerdict(comparison, guess);
  if (verdict.error) return '';
  const avl = comparison.avl.facts.height;
  const splay = comparison.splay.facts.height;
  const answer =
    verdict.shorter === 'draw'
      ? `Both trees are the same height: ${avl}.`
      : `${TREE_NAMES[verdict.shorter]} is shorter: height ${avl} vs ${splay}.`;
  return verdict.correct ? `Correct. ${answer}` : `Not quite. You predicted ${GUESS_NAMES[guess]}. ${answer}`;
}

/** One spoken description of the whole panel: the sequence, both measured
 *  trees, and which is shorter. */
export function compareSpokenSummary(comparison) {
  if (!comparison?.avl || !comparison?.splay) return 'No comparison is available.';
  const facts = (kind) => {
    const measured = comparison[kind].facts;
    return `${TREE_NAMES[kind]}: ${measured.count} keys, height ${measured.height}, root ${measured.root}, ${measured.rotations} rotations to build.`;
  };
  const shorter = compareShorter(comparison);
  const verdict =
    shorter === null
      ? ''
      : shorter === 'draw'
        ? 'Both trees are the same height.'
        : `${TREE_NAMES[shorter]} is shorter.`;
  return `Comparing AVL and Splay for the inserts ${comparison.values.join(', ')}. ${facts('avl')} ${facts('splay')} ${verdict}`.trim();
}

/** The sequence a page's compare panel uses: its own dataset when the page is
 *  seeded with one, otherwise that page's default. A dataset from the other
 *  lab is not a preset this page can build, so it falls back to the default. */
export function compareDataset(type, preset) {
  const table = type === 'avl' ? AVL_PRESETS : type === 'splay' ? SPLAY_PRESETS : null;
  if (!table) return { error: `Unknown tree type: ${type}.` };
  const key = preset && table[preset] ? preset : DEFAULT_COMPARE_PRESET[type];
  return { preset: key, label: table[key].label, values: [...table[key].values] };
}

/**
 * The stage mode: what the Animation panel shows — the recorded animation,
 * or only what the program printed.
 *
 * There is one execution either way. The run goes through the same traced
 * engine, and switching the panel changes nothing about it: the trace, the
 * step the learner is on and the playing state are carried through untouched,
 * exactly the way the canvas choice behaves. The mode is presentation only,
 * so it is remembered between visits like the other presentation choices —
 * but an unreadable or missing value falls back to Visualize rather than
 * guessing or blanking the panel.
 */

/** The two things the panel can show, in the order the toggle offers them. */
export const STAGE_MODES = ["output", "visualize"];

export const DEFAULT_STAGE_MODE = "visualize";
export const STAGE_MODE_STORAGE_KEY = "codelens-stage-mode";

export const STAGE_MODE_LABELS = {
  output: "Output",
  visualize: "Visualize",
};

export const STAGE_MODE_BLURBS = {
  output: "Only what the program printed, exactly as it printed it",
  visualize: "The recorded animation, one step at a time",
};

/** True when `value` names one of the two things the panel can show. */
export function isStageMode(value) {
  return STAGE_MODES.includes(value);
}

/** A usable mode: the choice if we have it, otherwise Visualize. */
export function normalizeStageMode(value) {
  return isStageMode(value) ? value : DEFAULT_STAGE_MODE;
}

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The saved mode, or the default. Anything unusable falls back safely. */
export function loadStageMode(store = defaultStore()) {
  if (!store) return DEFAULT_STAGE_MODE;
  let raw = null;
  try {
    raw = store.getItem(STAGE_MODE_STORAGE_KEY);
  } catch {
    return DEFAULT_STAGE_MODE;
  }
  return isStageMode(raw) ? raw : DEFAULT_STAGE_MODE;
}

/** Save a mode. Returns whether the write happened; never throws. */
export function saveStageMode(mode, store = defaultStore()) {
  if (!isStageMode(mode) || !store) return false;
  try {
    store.setItem(STAGE_MODE_STORAGE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}

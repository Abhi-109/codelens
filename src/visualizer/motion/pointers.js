// Active pointers on the data picture: which cell the step's line reads or
// writes, and where each index variable currently points.
//
// The audit's finding was that the picture was faithful but inert: `i`,
// `left`/`right` and `grid[r][c]` never appeared on the drawing, so a learner
// could not see which character a line reads or which cell it is about to
// change. Two sources fix that, and both are facts, never guesses:
//
//   P1 — the statement the step's line belongs to. Every subscript link that
//        resolves becomes a pointer with the expression as written as its
//        label (`i - 1`, `j + 1`, `r`, `c`). This is the spec's rule: index
//        markers come from the executed line.
//   P2 — standing index variables (spec: "index variables appear as labelled
//        arrows under their cells"). The whole source is scanned once per
//        source string for subscripts that are *exactly* a bare integer
//        variable of the stack (`text[i]`, `s[left]`, `grid[r]`), and that
//        cell is marked with the variable's name — so `i` stays visible even
//        on a line that does not mention it. Names resolve outward through
//        the frames, innermost first, the way Python reads them.
//
// Every refusal is deliberate: an expression outside the safe evaluator's
// grammar, an out-of-range index, a slice, a string-literal key, and any
// dict/set/attribute hop (string keys are not in the grammar, so a dict
// pointer could not be proven) produce no pointer at all. If unsure, no
// marker. The result is plain `{kind, objectId|frameId/name, index, label}`
// facts; `plan.js` turns them into the stage's existing slot keys, so a fact
// about an object that is not drawn simply never renders.

import { evaluateExpression, resolveIndex } from "../../animation/evaluate.js";
import { lineReferences } from "../../animation/lineShape.js";

/** A subscript that is one variable name, and nothing else. */
const BARE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The integer environment of the whole stack: outer frames first, inner shadow. */
function intEnv(frames) {
  const env = {};
  for (const frame of frames ?? []) {
    for (const [name, value] of Object.entries(frame?.variables ?? {})) {
      if (value?.type === "int" && Number.isSafeInteger(value.value)) env[name] = value.value;
    }
  }
  return env;
}

/** The innermost frame that owns `name`, with the recorded value it holds. */
function ownerOf(frames, name) {
  for (let i = (frames ?? []).length - 1; i >= 0; i -= 1) {
    const frame = frames[i];
    if (Object.hasOwn(frame?.variables ?? {}, name)) {
      return { frameId: frame.frame_id, value: frame.variables[name] };
    }
  }
  return null;
}

/**
 * The statements of the source, parsed once per source string. A step's
 * line resolves to the statement that contains it (startLine..endLine), and
 * the standing scan reads every statement's references.
 */
let parsedSource = null;

function statementsOf(source) {
  const text = typeof source === "string" ? source : "";
  if (parsedSource && parsedSource.source === text) return parsedSource.statements;
  const statements = [];
  const seen = new Set();
  const lineCount = text.split("\n").length;
  for (let n = 1; n <= lineCount; n += 1) {
    const { statement, refs } = lineReferences(text, n);
    // Every line of one statement reports the same statement: keep the first.
    if (!statement || seen.has(statement.startLine)) continue;
    seen.add(statement.startLine);
    statements.push({ startLine: statement.startLine, endLine: statement.endLine, refs });
  }
  parsedSource = { source: text, statements };
  return statements;
}

/**
 * Walk one reference through the recorded state, calling `emit` for every
 * subscript link that resolves to a cell of a drawn container. A link that
 * cannot be proven stops the walk; it never emits a near-miss.
 */
function walkRef(ref, ctx, emit) {
  const owner = ownerOf(ctx.frames, ref.base);
  if (!owner) return;
  let value = owner.value;
  const base = owner.value;
  for (const access of ref.access) {
    if (access.kind === "attr") {
      const object = value?.type === "ref" ? ctx.heap?.[value.id] : null;
      if (object?.type !== "object") return;
      const attribute = (object.attrs ?? []).find((item) => item.name === access.name);
      if (!attribute) return;
      value = attribute.value;
      continue;
    }
    const label = String(access.text ?? "").trim();
    if (label === "" || access.slice) return;
    const index = evaluateExpression(label, ctx.env);
    if (index === null) return;

    // A recorded string has no object id: its character cells belong to the
    // variable's own card, and only while the walk is still on the base
    // variable (an attribute that happens to hold a string is not drawn as
    // this variable's characters).
    if (value?.type === "str") {
      if (value !== base || !ctx.bareOnlyPass(label)) return;
      const at = resolveIndex(index, Array.from(value.value ?? "").length);
      if (at === null) return;
      if (Number.isInteger(owner.frameId)) {
        emit({ kind: "text", frameId: owner.frameId, name: ref.base, index: at, label });
      }
      return;
    }

    const objectId = value?.type === "ref" ? value.id : null;
    const object = objectId === null ? null : ctx.heap?.[objectId];
    if (object?.type !== "list" && object?.type !== "tuple") return;
    const at = resolveIndex(index, (object.items ?? []).length);
    if (at === null) return;
    if (ctx.bareOnlyPass(label)) emit({ kind: "cell", objectId, index: at, label });
    value = object.items[at] ?? null;
    if (!value) return;
  }
}

/**
 * The index pointers for one step, as plain facts.
 *
 * @param {{source?: string, line?: number|null, frames?: Array|null,
 *   heap?: Object|null}} [input] the program text, the step's line, and the
 *   recorded stack (innermost frame last) with its heap
 * @returns {Array<{kind: "cell"|"text", objectId?: string, frameId?: number,
 *   name?: string, index: number, label: string}>}
 */
export function pointerTargets({ source = "", line = null, frames = null, heap = null } = {}) {
  const env = intEnv(frames);
  const seen = new Set();
  const facts = [];
  const emit = (fact) => {
    const owner = fact.kind === "cell" ? fact.objectId : `${fact.frameId}:${fact.name}`;
    const id = `${fact.kind}:${owner}:${fact.index}:${fact.label}`;
    if (seen.has(id)) return;
    seen.add(id);
    facts.push(fact);
  };

  const statements = statementsOf(source);
  const walk = (refs, bareOnly) => {
    const ctx = {
      frames: frames ?? [],
      heap: heap ?? {},
      env,
      // P1 accepts any resolvable link; P2 only a bare variable name.
      bareOnlyPass: (label) => !bareOnly || BARE_NAME.test(label),
    };
    for (const ref of refs) walkRef(ref, ctx, emit);
  };

  // P1: the statement the step's line runs inside.
  if (Number.isInteger(line)) {
    for (const statement of statements) {
      if (line < statement.startLine || line > statement.endLine) continue;
      walk(statement.refs, false);
    }
  }
  // P2: every bare index variable the source ever subscripts by name.
  for (const statement of statements) walk(statement.refs, true);

  return facts;
}

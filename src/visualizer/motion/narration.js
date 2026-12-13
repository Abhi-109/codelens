// The narration layer: the one plain sentence the stage shows about the step
// on screen.
//
// The stage's own feedback already explains what it can prove from the
// recorded diff — a value entering a cell, a swap, a raised error — and those
// sentences stay first: they describe the motion the learner is watching.
// Every other step (the first line of a run, a loop coming round, an
// assignment only a local can see) used to fall through to a bare "step" chip
// with no sentence at all. This module fills those gaps from the teaching
// layer the rest of the app already uses (`src/tracer/explain.js`), which
// reads the same trace and can never contradict it.
//
// Pure: no React, no trace mutation, and no word that is not in the trace or
// the source.

import { explainStep, insideOpenBracket } from "../../tracer/explain.js";

/** What the teaching layer says for a line that continues an earlier bracket. */
const CONTINUATION = "Evaluates this part of the expression.";

/**
 * The 1-based line where the bracket this line continues was opened, or null
 * when the line does not continue one.
 *
 * The scan reads strings and comments exactly the way `insideOpenBracket`
 * does, so a bracket inside a literal never opens an expression. Only an
 * unclosed bracket counts, and it is the outermost one: a value that starts on
 * line 1 and keeps opening brackets on later lines still starts on line 1.
 *
 * @param {string} source the program text
 * @param {number} line 1-based line that is still inside a bracket
 * @returns {number|null}
 */
function expressionStartLine(source, line) {
  const lines = String(source ?? "").split("\n");
  let depth = 0;
  let quote = null;
  let escaped = false;
  let openedAt = null;
  for (let i = 0; i < Math.min(Number(line) - 1, lines.length); i += 1) {
    const text = lines[i];
    for (let j = 0; j < text.length; j += 1) {
      const char = text[j];
      if (quote) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) quote = null;
        continue;
      }
      if (char === "#") break;
      if (char === "'" || char === '"') {
        const triple = text.startsWith(char.repeat(3), j);
        quote = triple ? char.repeat(3) : char;
        if (triple) j += 2;
        continue;
      }
      if (char === "(" || char === "[" || char === "{") {
        depth += 1;
        if (depth === 1) openedAt = i + 1;
      } else if (char === ")" || char === "]" || char === "}") {
        depth = Math.max(0, depth - 1);
        if (depth === 0) openedAt = null;
      }
    }
    // No single-line string crosses a newline, exactly as in explain.js.
    if (quote && quote.length === 1) quote = null;
    escaped = false;
  }
  return depth > 0 ? openedAt : null;
}

/**
 * The sentence for the step at `plan.index`, built only from the recorded
 * trace and the program text. Returns null when the recording is not
 * available — a plan built without its run has nothing to narrate from, and
 * inventing a sentence would break the stage's one rule.
 *
 * @param {Object|null} plan a plan from `planMotion`
 * @param {{trace?: Array}|null} [stage] the run behind the plan
 * @returns {string|null}
 */
export function narrate(plan, stage) {
  const trace = stage?.trace;
  if (!plan || !Array.isArray(trace) || !Number.isInteger(plan.index)) return null;
  if (!trace[plan.index]) return null;
  const source = typeof plan.source === "string" ? plan.source : "";
  const { text } = explainStep(trace, plan.index, source);
  // "Evaluates this part of the expression" is honest but says nothing about
  // where the value began; the source says, so name the line it starts on.
  if (text === CONTINUATION && plan.line != null && insideOpenBracket(source, plan.line)) {
    const start = expressionStartLine(source, plan.line);
    if (start !== null && start !== plan.line) {
      return `This line is part of the expression that starts on line ${start}.`;
    }
  }
  return text || null;
}

/* The drawing half of the data-structure lab.
 *
 * It only reads a snapshot, its marks and the step's structured detail: it
 * never applies an operation or invents a value. That is what lets Back, Next
 * and seeking show a past frame exactly, with no highlight left over from a
 * step the learner did not take.
 *
 * The drawing is decorative for assistive technology; each view carries a
 * spoken summary of the same state instead.
 */

import { useMemo, useState } from 'react';
import { hashBreakdown, hashFunctionLabel, probeDistance, strategyLabel } from './hashTable.js';
import { layoutGraph } from './graphLayout.js';
import { layoutTree } from './tree.js';
import { compareSpokenSummary, compareVerdictText, predictionVerdict } from './treeCompare.js';

const MARK_CLASSES = [
  'active',
  'compare',
  'done',
  'found',
  'collision',
  'inserted',
  'deleted',
  'tombstone',
  'swap',
  'z',
  'y',
  'x',
  'target',
  'successor',
];

const marksFor = (marks, key) =>
  MARK_CLASSES.filter((kind) => marks[kind]?.includes(key)).map((kind) => `is-${kind}`).join(' ');

const cellClass = (marks, key, base) => `${base} ${marksFor(marks, key)}`.trim();

const emptyMarks = Object.fromEntries(MARK_CLASSES.map((kind) => [kind, []]));

function Empty({ children }) {
  return <p className="ds-empty">{children}</p>;
}

/* --- Arrays --------------------------------------------------------------- */

function ArrayView({ state, marks }) {
  return (
    <div className="ds-array">
      <ol className="ds-cells" aria-hidden="true">
        {Array.from({ length: state.capacity }).map((_, index) => {
          const filled = index < state.values.length;
          return (
            <li key={index} className={cellClass(marks, String(index), `ds-cell${filled ? '' : ' ds-cell-empty'}`)}>
              <span className="ds-value">{filled ? state.values[index] : ''}</span>
              <span className="ds-index">{index}</span>
            </li>
          );
        })}
      </ol>
      <p className="ds-note">
        length {state.values.length} · capacity {state.capacity}
      </p>
    </div>
  );
}

/* --- Linked list ---------------------------------------------------------- */

function ListView({ state, marks }) {
  const cycleTo = state.cycleTo ?? null;
  return (
    <div className="ds-linked">
      <span className="ds-end" aria-hidden="true">
        head
      </span>
      <ol className="ds-chain" aria-hidden="true">
        {state.values.map((value, index) => (
          <li key={index} className="ds-chain-item">
            <span className={cellClass(marks, String(index), 'ds-node')}>{value}</span>
            <span className="ds-link">{state.doubly ? '⇄' : '→'}</span>
          </li>
        ))}
        <li className="ds-chain-item">
          <span className="ds-null">
            {cycleTo === null ? 'null' : `node ${cycleTo} ↩`}
          </span>
        </li>
      </ol>
      <span className="ds-end" aria-hidden="true">
        tail
      </span>
      <p className="ds-note ds-note-wide">
        {state.doubly ? 'doubly linked · previous and next pointers' : 'singly linked · next pointers only'}
        {cycleTo !== null ? ` · cycle: tail → node ${cycleTo}` : ''}
      </p>
    </div>
  );
}

/* --- Stack and queue ------------------------------------------------------ */

function StackView({ state, marks }) {
  const top = state.values.length - 1;
  return (
    <div className="ds-stack" aria-hidden="true">
      <span className="ds-end">top</span>
      {state.values.length === 0 ? (
        <span className="ds-empty-cell">empty</span>
      ) : (
        [...state.values].reverse().map((value, at) => {
          const index = top - at;
          return (
            <span key={index} className={cellClass(marks, String(index), 'ds-plate')}>
              {value}
            </span>
          );
        })
      )}
      <span className="ds-end">bottom</span>
    </div>
  );
}

function QueueView({ state, marks }) {
  const mode = state.mode ?? 'simple';

  if (mode === 'circular') {
    const capacity = Number(state.capacity ?? 5);
    const front = Number(state.front ?? 0);
    return (
      <div className="ds-queue ds-queue-circular">
        <span className="ds-end">front slot {front}</span>
        <ol className="ds-slot-cells" aria-hidden="true">
          {Array.from({ length: capacity }).map((_, physical) => {
            const logical = (physical - front + capacity) % capacity;
            const filled = logical < state.values.length;
            const isFront = filled && logical === 0;
            const isRear = filled && logical === state.values.length - 1;
            return (
              <li
                key={physical}
                className={`${cellClass(marks, String(logical), `ds-plate ds-slot-cell${filled ? '' : ' ds-slot-cell-empty'}`)}${isFront ? ' is-front' : ''}${isRear ? ' is-rear' : ''}`}
              >
                <span className="ds-slot-address">{physical}</span>
                <span className="ds-slot-value">{filled ? state.values[logical] : ''}</span>
                {isFront ? <span className="ds-slot-tag">front</span> : isRear ? <span className="ds-slot-tag">rear</span> : null}
              </li>
            );
          })}
        </ol>
        <span className="ds-end">
          size {state.values.length}/{capacity}
        </span>
      </div>
    );
  }

  const priorities = state.priorities ?? [];
  return (
    <div className="ds-queue" aria-hidden="true">
      <span className="ds-end">front</span>
      {state.values.length === 0 ? (
        <span className="ds-empty-cell">empty</span>
      ) : (
        state.values.map((value, index) => (
          <span key={index} className={cellClass(marks, String(index), 'ds-plate')}>
            {value}
            {mode === 'priority' ? <span className="ds-priority">p{priorities[index] ?? 0}</span> : null}
          </span>
        ))
      )}
      <span className="ds-end">back</span>
    </div>
  );
}

/* --- Binary search tree --------------------------------------------------- */

/* The legend names only the roles this frame actually uses. Splay roles mean
   access/parent/grandparent, so the labels follow the tree type. */
const AVL_ROLE_LEGEND = [
  ['z', 'z · unbalanced'],
  ['y', 'y · heavy child'],
  ['x', 'x · case child'],
  ['target', 'target · delete'],
  ['successor', 'successor'],
];
const COMPARE_KEYS = ['avl', 'splay'];
const SPLAY_ROLE_LEGEND = [
  ['z', 'z · accessed'],
  ['y', 'y · parent'],
  ['x', 'x · grandparent'],
  ['target', 'target · delete'],
  ['successor', 'successor'],
];

/** A compact before/after diagram. Keys are real; the rotation's roles keep
 *  their border shape so the same node is recognisable in both panes. */
export function MiniTree({ root, keyOf, roles, label }) {
  const layout = layoutTree(root, { keyOf });
  const roleOf = (key) =>
    Object.entries(roles ?? {}).find(([, id]) => String(id) === String(key))?.[0] ?? null;
  return (
    <figure className="ds-mini">
      <figcaption>{label}</figcaption>
      <svg
        className="ds-mini-tree"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="presentation"
        aria-hidden="true"
        focusable="false"
      >
        {layout.links.map((link) => (
          <line
            key={link.key}
            className="ds-edge"
            x1={link.from.x}
            y1={link.from.y}
            x2={link.to.x}
            y2={link.to.y}
          />
        ))}
        {layout.nodes.map((entry) => {
          const role = roleOf(entry.key);
          return (
            <g
              key={entry.key}
              className={`ds-tree-node ds-mini-node${role ? ` is-${role}` : ''}`}
            >
              <circle cx={entry.x} cy={entry.y} r="14" />
              <text x={entry.x} y={entry.y} dy="0.35em" textAnchor="middle">
                {entry.node.value}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** The before/after pair for an applied rotation. It only exists once the
 *  operation model put the pre-rotation tree in `detail.before`; nothing here
 *  reconstructs an earlier state. */
function RotationCard({ state, detail, keyOf }) {
  if (detail?.phase !== 'rotate' || !detail.before || !detail.rotation) return null;
  const { kind, pivot } = detail.rotation;
  return (
    <figure className="ds-rotation-card">
      <figcaption>
        <strong>{detail.case ?? 'Rotation'}</strong> · {kind} at {pivot}
      </figcaption>
      <div className="ds-rotation-panes">
        <MiniTree root={detail.before} keyOf={keyOf} roles={detail.roles} label="Before" />
        <MiniTree root={state.root} keyOf={keyOf} roles={detail.roles} label="After" />
      </div>
    </figure>
  );
}

/* The compare panel: the same insertion sequence built by both tree engines.
   It shows the engines' final states and their measured facts; it never
   replays a playhead or draws a step either engine did not record. */
const byId = (at) => at.id;
const TREE_NAMES = { avl: 'AVL', splay: 'Splay' };

export function TreeCompare({ comparison, type }) {
  // The guess is local to the open panel: closing it forgets the answer.
  const [prediction, setPrediction] = useState(null);
  if (!comparison) return null;
  const revealed = prediction !== null;
  const verdict = prediction && prediction !== 'skip' ? predictionVerdict(comparison, prediction) : null;
  const answered = verdict && !verdict.error;
  const announcement = revealed
    ? `${answered && prediction !== 'skip' ? (verdict.correct ? 'Your prediction was correct. ' : 'Your prediction was not correct. ') : ''}${compareSpokenSummary(comparison)}`
    : '';
  return (
    <section className="ds-compare" aria-labelledby="ds-compare-title">
      <h3 id="ds-compare-title">AVL vs Splay</h3>
      <p className="ds-compare-source">
        Same inserts, in order: {comparison.values.join(', ')}.
      </p>
      <div className="ds-compare-predict" role="group" aria-labelledby="ds-compare-question">
        <p id="ds-compare-question">Which tree will be shorter?</p>
        <div className="ds-compare-choices">
          {COMPARE_KEYS.map((kind) => (
            <button
              key={kind}
              type="button"
              className="ds-btn"
              aria-pressed={prediction === kind}
              onClick={() => setPrediction(kind)}
            >
              {TREE_NAMES[kind]}
            </button>
          ))}
          <button
            type="button"
            className="ds-btn"
            aria-pressed={prediction === 'draw'}
            onClick={() => setPrediction('draw')}
          >
            The same height
          </button>
          <button type="button" className="ds-btn" onClick={() => setPrediction('skip')}>
            Show without predicting
          </button>
        </div>
      </div>
      {answered ? (
        <p className={`ds-compare-verdict${verdict.correct ? ' is-correct' : ''}`}>
          {compareVerdictText(comparison, prediction)}
        </p>
      ) : null}
      {revealed ? (
        <div className="ds-compare-panes">
          {COMPARE_KEYS.map((kind) => {
            const tree = comparison[kind];
            return (
              <div
                key={kind}
                className={`ds-compare-pane${kind === type ? ' is-current' : ''}`}
              >
                <MiniTree root={tree.state.root} keyOf={byId} label={TREE_NAMES[kind]} />
                <p className="ds-compare-facts">
                  Height {tree.facts.height} · root {tree.facts.root} · {tree.facts.count} keys ·{' '}
                  {tree.facts.rotations} rotations to build
                </p>
              </div>
            );
          })}
        </div>
      ) : null}
      <p className="ds-sr" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}

function TreeView({ state, marks, detail, type }) {
  if (!state.root) return <Empty>The tree is empty. Insert a value to start it.</Empty>;
  // A node with an id keeps that stable key, so a rotation glides the same
  // node. The plain BST has no ids and keeps using its value.
  const keyed = state.root.id !== undefined;
  const metrics = type === 'avl';
  const keyOf = keyed ? (at) => at.id : (at) => String(at.value);
  const { nodes, links, width, height } = layoutTree(state.root, { keyOf });
  const ghost = detail?.ghost && nodes.find((entry) => entry.key === detail.ghost.id);
  const legend = type === 'splay' ? SPLAY_ROLE_LEGEND : AVL_ROLE_LEGEND;
  const usedRoles = legend.filter(([kind]) => marks[kind]?.length);
  // The pre-rotation outline is drawn only when a frame recorded one.
  const before =
    detail?.phase === 'rotate' && detail.before
      ? layoutTree(detail.before, { keyOf })
      : null;
  const boxWidth = Math.max(width, before?.width ?? 0);
  const boxHeight = Math.max(height, before?.height ?? 0);

  // Badges read the heights the engine stored on the node. The balance factor
  // is that stored bookkeeping, not a fresh walk, so badge and readout agree.
  const balanceOf = (at) => (at.left?.height ?? 0) - (at.right?.height ?? 0);

  return (
    <div className="ds-tree-wrap">
      <svg
        className="ds-tree"
        viewBox={`0 0 ${boxWidth} ${boxHeight}`}
        role="presentation"
        aria-hidden="true"
        focusable="false"
      >
        {before ? (
          <g className="ds-ghost-tree">
            {before.links.map((link) => (
              <line
                key={`ghost-${link.key}`}
                className="ds-ghost-edge"
                x1={link.from.x}
                y1={link.from.y}
                x2={link.to.x}
                y2={link.to.y}
              />
            ))}
            {before.nodes.map((entry) => (
              <circle
                key={`ghost-${entry.key}`}
                className="ds-ghost-node"
                cx={entry.x}
                cy={entry.y}
                r="20"
              />
            ))}
          </g>
        ) : null}
        {links.map((link) => (
          <line
            key={link.key}
            className="ds-edge"
            x1={link.from.x}
            y1={link.from.y}
            x2={link.to.x}
            y2={link.to.y}
          />
        ))}
        {nodes.map((entry) => {
          const balance = balanceOf(entry.node);
          const unbalanced = Math.abs(balance) > 1;
          const shown = balance < 0 ? `−${Math.abs(balance)}` : String(balance);
          return (
            <g
              key={entry.key}
              // A CSS transform (not the SVG attribute) is what transitions:
              // the key is the node id, so the same element glides.
              style={{ transform: `translate(${entry.x}px, ${entry.y}px)` }}
              className={cellClass(marks, entry.key, 'ds-tree-node')}
            >
              <circle cx="0" cy="0" r="20" />
              <text x="0" y="0" dy="0.35em" textAnchor="middle">
                {entry.node.value}
              </text>
              {metrics && typeof entry.node.height === 'number' ? (
                <>
                  <text className="ds-node-height" x="23" y="-9">
                    h{entry.node.height}
                  </text>
                  <text
                    className={`ds-node-balance${unbalanced ? ' is-unbalanced' : ''}`}
                    x="0"
                    y="31"
                    textAnchor="middle"
                  >
                    {unbalanced ? `⚠ bf ${shown}` : `bf ${shown}`}
                  </text>
                </>
              ) : null}
            </g>
          );
        })}
        {ghost ? (
          <text className="ds-ghost" x={ghost.x} y={ghost.y - 28} textAnchor="middle">
            {detail.ghost.value}
          </text>
        ) : null}
      </svg>
      {usedRoles.length ? (
        <div className="ds-tree-legend" aria-hidden="true">
          {usedRoles.map(([kind, label]) => (
            <span key={kind} className={`ds-role ds-role-${kind}`}>
              {label}
            </span>
          ))}
        </div>
      ) : null}
      <RotationCard state={state} detail={detail} keyOf={keyOf} />
    </div>
  );
}

/* --- Graph ---------------------------------------------------------------- */

function GraphView({ state, marks, detail }) {
  const layout = useMemo(() => layoutGraph(state), [state]);
  const positions = layout.positions;
  const R = 19;
  const nodePosition = (id) => positions.get(id) ?? { x: R + 4, y: R + 4 };

  const trim = (from, to) => {
    const a = nodePosition(from);
    const b = nodePosition(to);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      x1: a.x + (dx / len) * R,
      y1: a.y + (dy / len) * R,
      x2: b.x - (dx / len) * R,
      y2: b.y - (dy / len) * R,
    };
  };

  const activeEdge = detail?.edge ?? null;
  const isActiveEdge = (a, b) =>
    activeEdge &&
    ((activeEdge[0] === a && activeEdge[1] === b) ||
      (!state.directed && activeEdge[0] === b && activeEdge[1] === a));

  const curveFor = (a, b) => {
    const p = trim(a, b);
    // A gentle curve keeps long edges readable; straight would cross nodes.
    const mx = (p.x1 + p.x2) / 2;
    const my = (p.y1 + p.y2) / 2;
    const dx = p.x2 - p.x1;
    const dy = p.y2 - p.y1;
    const len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(24, len * 0.12);
    return `M${p.x1},${p.y1} Q${mx - (dy / len) * bend},${my + (dx / len) * bend} ${p.x2},${p.y2}`;
  };

  const queue = detail?.queue ?? [];
  const stack = detail?.stack ?? [];
  const order = detail?.order ?? marks.done ?? [];
  const current = detail?.current ?? (marks.active?.[0] ?? null);

  return (
    <div className="ds-graph-wrap">
      <svg
        className="ds-graph"
        viewBox={layout.viewBox}
        role="presentation"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <marker id="ds-graph-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" className="ds-arrow-head" />
          </marker>
        </defs>
        {state.edges.map(([a, b]) => {
          const active = isActiveEdge(a, b);
          return (
            <path
              key={`${a}-${b}`}
              className={`ds-edge${active ? ' is-active' : ''}`}
              d={curveFor(a, b)}
              markerEnd={state.directed ? 'url(#ds-graph-arrow)' : undefined}
            />
          );
        })}
        {state.nodes.map((id) => {
          const { x, y } = nodePosition(id);
          const isCurrent = current === id || marks.active?.includes(id);
          return (
            <g
              key={id}
              className={`${cellClass(marks, id, 'ds-graph-node')}${id === state.start ? ' is-start' : ''}${isCurrent ? ' is-current' : ''}`}
            >
              <title>{id === state.start ? `${id} (start)` : id}</title>
              <circle cx={x} cy={y} r={R} />
              <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize={id.length > 4 ? 10 : 13}>
                {id}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="ds-graph-legend" aria-hidden="true">
        <span className="ds-legend-item"><i className="ds-legend-swatch is-start" />start</span>
        <span className="ds-legend-item"><i className="ds-legend-swatch is-current" />current</span>
        <span className="ds-legend-item"><i className="ds-legend-swatch is-done" />visited</span>
        <span className="ds-legend-item"><i className="ds-legend-swatch is-edge" />active edge</span>
      </div>
      {order.length ? (
        <p className="ds-graph-order">
          <strong>Order:</strong> {order.join(' → ')}
          {queue.length ? ` · Queue: ${queue.join(', ')}` : ''}
          {stack.length ? ` · Stack: ${stack.join(', ')}` : ''}
        </p>
      ) : null}
    </div>
  );
}

/* --- Hash table ----------------------------------------------------------- */

function HashJourney({ detail }) {
  if (!detail || (detail.raw === undefined && detail.index === undefined)) return null;
  const stage = detail.kind;
  const bucketOn = ['hash', 'compare', 'collision', 'tombstone', 'missing', 'insert', 'found', 'delete'].includes(stage);
  return (
    <div className="ds-journey" aria-hidden="true">
      {detail.key !== undefined && detail.key !== null ? <span className="ds-journey-chip">{detail.key}</span> : null}
      {detail.raw !== undefined ? (
        <>
          <span className="ds-journey-arrow">→</span>
          <span className={`ds-journey-chip${stage === 'hash' ? ' is-on' : ''}`}>hash {detail.raw}</span>
        </>
      ) : null}
      {detail.index !== undefined ? (
        <>
          <span className="ds-journey-arrow">→</span>
          <span className={`ds-journey-chip${bucketOn ? ' is-on' : ''}`}>bucket {detail.index}</span>
        </>
      ) : null}
      {detail.probes ? (
        <>
          <span className="ds-journey-arrow">→</span>
          <span className={`ds-journey-chip${bucketOn && stage !== 'hash' ? ' is-on' : ''}`}>
            {detail.probes} {detail.probes === 1 ? 'probe' : 'probes'}
          </span>
        </>
      ) : null}
    </div>
  );
}

/** Highlight the formula fragment the current calculation step is working on.
 *  `term` is a literal substring of the engine's formula string. */
function FormulaLine({ formula, term }) {
  const at = term ? formula.indexOf(term) : -1;
  if (at < 0) return <code>{formula}</code>;
  return (
    <code>
      {formula.slice(0, at)}
      <mark className="ds-term">{term}</mark>
      {formula.slice(at + term.length)}
    </code>
  );
}

/** The calculation panel. Every number it shows came from `hashBreakdown` in
 *  the engine, either attached to this frame or recomputed by the same
 *  function for a key the learner typed; nothing here parses or evaluates a
 *  formula of its own. */
function HashFormula({ state, detail }) {
  const [draft, setDraft] = useState(null);
  const [step, setStep] = useState(0);
  const frameKey = detail?.breakdown?.key ?? detail?.key ?? null;
  const key = draft ?? frameKey ?? 'apple';
  const trimmed = String(key).trim();
  const fromFrame = detail?.breakdown;
  const breakdown =
    fromFrame &&
    fromFrame.key === trimmed &&
    fromFrame.capacity === state.capacity &&
    fromFrame.fn === state.hashFn
      ? fromFrame
      : trimmed
        ? hashBreakdown(state.hashFn, trimmed, state.capacity, state.universal)
        : null;
  const active = breakdown ? Math.min(step, breakdown.steps.length - 1) : 0;
  const current = breakdown?.steps[active] ?? null;

  return (
    <details className="ds-formula">
      <summary>Formula breakdown · {hashFunctionLabel(state.hashFn)}</summary>
      <div className="ds-formula-body">
        {breakdown ? (
          <>
            <p className="ds-formula-line">
              <FormulaLine formula={breakdown.formula} term={current?.term} />
            </p>
            <div className="ds-formula-nav">
              <button
                type="button"
                className="ds-formula-btn"
                onClick={() => setStep(Math.max(0, active - 1))}
                disabled={active === 0}
                aria-label="Previous calculation step"
              >
                Back
              </button>
              <span className="ds-formula-count">
                step {active + 1} / {breakdown.steps.length}
              </span>
              <button
                type="button"
                className="ds-formula-btn"
                onClick={() => setStep(Math.min(breakdown.steps.length - 1, active + 1))}
                disabled={active >= breakdown.steps.length - 1}
                aria-label="Next calculation step"
              >
                Next
              </button>
            </div>
            <ol className="ds-formula-steps">
              {breakdown.steps.map((entry, index) => (
                <li key={`${entry.title}-${index}`}>
                  <button
                    type="button"
                    className={`ds-formula-step${index === active ? ' is-on' : ''}`}
                    onClick={() => setStep(index)}
                    aria-label={`Calculation step ${index + 1}`}
                    aria-current={index === active ? 'step' : undefined}
                  >
                    {index + 1}
                  </button>
                </li>
              ))}
            </ol>
            {current ? (
              <div className="ds-formula-current" aria-live="polite">
                <span className="ds-formula-title">{current.title}</span>
                <code className="ds-formula-expression">{current.expression}</code>
                {current.result ? <span className="ds-formula-result">= {current.result}</span> : null}
                <span className="ds-formula-note">{current.note}</span>
              </div>
            ) : null}
            <p className="ds-formula-sum">
              Raw hash <strong>{breakdown.raw}</strong> is not an index.
              {breakdown.raw === breakdown.index ? ' Here it happens to equal' : ' Normalised to'} bucket{' '}
              <strong>{breakdown.index}</strong> of {breakdown.capacity}.
            </p>
          </>
        ) : (
          <p className="ds-formula-note">Type a key to inspect its calculation.</p>
        )}
        <div className="ds-formula-try">
          <label className="ds-field">
            <span>Inspect key</span>
            <input
              type="text"
              value={key}
              onChange={(event) => {
                setDraft(event.target.value);
                setStep(0);
              }}
              aria-label="Inspect key"
            />
          </label>
          <button
            type="button"
            className="ds-formula-btn"
            onClick={() => {
              setDraft(null);
              setStep(0);
            }}
            aria-label="Reset calculation"
          >
            Reset
          </button>
        </div>
      </div>
    </details>
  );
}

function OldTable({ previous }) {
  if (!previous) return null;
  const entries =
    previous.table?.flatMap?.((cell) => (Array.isArray(cell) ? cell : cell && !cell.tombstone ? [cell] : [])) ?? [];
  return (
    <div className="ds-old-table">
      <span className="ds-old-label">before · capacity {previous.capacity}</span>
      <span className="ds-old-entries">
        {entries.length ? entries.map((entry) => `${entry.key}=${entry.value}`).join(' · ') : 'empty'}
      </span>
    </div>
  );
}

function HashView({ state, marks, detail }) {
  const open = state.strategy !== 'chaining';
  const load = state.count / state.capacity;
  return (
    <div className="ds-hash">
      <HashJourney detail={detail} />
      <OldTable previous={state.previous} />
      {state.count === 0 && !state.previous ? (
        <p className="ds-empty">The table is empty. Insert a key, or load a dataset under Advanced.</p>
      ) : null}
      <ol className="ds-buckets" aria-hidden="true">
        {state.table.map((cell, index) => (
          <li key={index} className={`ds-bucket ${marksFor(marks, `b${index}`)}`.trim()}>
            <span className="ds-bucket-index">{index}</span>
            {open ? (
              <span
                className={
                  cell === null
                    ? 'ds-slot ds-slot-empty'
                    : cell.tombstone
                      ? 'ds-slot ds-slot-tombstone'
                      : cellClass(marks, `e:${cell.key}`, 'ds-slot ds-slot-filled')
                }
              >
                {cell === null ? 'empty' : cell.tombstone ? '† tombstone' : `${cell.key}=${cell.value}`}
                {state.strategy === 'robin-hood' && cell !== null && !cell.tombstone ? (
                  <span className="ds-slot-distance">
                    d{probeDistance(state.hashFn, cell.key, index, state.capacity, state.universal)}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="ds-chain-inline">
                {cell.length === 0 ? (
                  <span className="ds-slot ds-slot-empty">empty</span>
                ) : (
                  cell.map((entry) => (
                    <span key={entry.key} className={cellClass(marks, `e:${entry.key}`, 'ds-chain-entry')}>
                      {entry.key}={entry.value}
                    </span>
                  ))
                )}
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="ds-note">
        {strategyLabel(state.strategy)} · {state.count} {state.count === 1 ? 'key' : 'keys'} · capacity{' '}
        {state.capacity} · load {load.toFixed(2)} · {state.tombstones}{' '}
        {state.tombstones === 1 ? 'tombstone' : 'tombstones'}
        {state.hashFn === 'universal'
          ? ` · a ${state.universal.a} · b ${state.universal.b} · p ${state.universal.p} · seed ${state.universal.seed}`
          : ''}
      </p>
      <HashFormula state={state} detail={detail} />
    </div>
  );
}

/* --- The spoken summary and the switch ------------------------------------ */

function summaryOf(type, state, marks) {
  const visited = marks.done.length ? ` Visited: ${marks.done.join(', ')}.` : '';
  if (type === 'array') {
    return `Array of ${state.values.length} values: ${state.values.join(', ') || 'empty'}. Capacity ${state.capacity}.`;
  }
  if (type === 'linked-list') {
    const cycle = state.cycleTo ?? null;
    return `Linked list from head: ${state.values.join(' → ') || 'empty'} → ${cycle === null ? 'null' : `node ${cycle} (cycle)`}.${state.doubly ? ' Doubly linked.' : ' Singly linked.'}`;
  }
  if (type === 'stack') {
    return `Stack from top: ${[...state.values].reverse().join(', ') || 'empty'}.`;
  }
  if (type === 'queue') {
    const mode = state.mode ?? 'simple';
    if (mode === 'circular') {
      return `Circular queue of ${state.capacity} slots, front at slot ${state.front}, holding ${state.values.join(', ') || 'nothing'}.`;
    }
    if (mode === 'priority') {
      return `Priority queue from front: ${state.values.map((value, index) => `${value} (priority ${state.priorities?.[index] ?? 0})`).join(', ') || 'empty'}.`;
    }
    return `Queue from front: ${state.values.join(', ') || 'empty'}.`;
  }
  if (type === 'bst' || type === 'avl' || type === 'splay') {
    const values = [];
    const walk = (at) => {
      if (!at) return;
      walk(at.left);
      values.push(at.value);
      walk(at.right);
    };
    walk(state.root);
    if (type === 'splay') {
      const root = state.root ? ` Root ${state.root.value}.` : '';
      return `Splay tree in order: ${values.join(', ') || 'empty'}.${root}${visited}`;
    }
    const label = type === 'avl' ? 'AVL tree' : 'Binary search tree';
    const tall = type === 'avl' ? ` Height ${state.root?.height ?? 0}.` : '';
    return `${label} in order: ${values.join(', ') || 'empty'}.${tall}${visited}`;
  }
  if (type === 'hash-table') {
    const load = state.count / state.capacity;
    return `Hash table: ${state.count} keys in ${state.capacity} buckets using ${strategyLabel(state.strategy)}, load factor ${load.toFixed(2)}, ${state.tombstones} tombstones.${visited}`;
  }
  return `Graph nodes ${state.nodes.join(', ')}.${state.directed ? ' Directed.' : ' Undirected.'}${state.start ? ` Start ${state.start}.` : ''}${visited}`;
}

export default function StructureView({ type, state, marks = emptyMarks, detail = null }) {
  const view = {
    array: ArrayView,
    'linked-list': ListView,
    stack: StackView,
    queue: QueueView,
    bst: TreeView,
    avl: TreeView,
    splay: TreeView,
    graph: GraphView,
    'hash-table': HashView,
  }[type];
  if (!view) return null;
  const View = view;
  return (
    <div className={`ds-view ds-view-${type}`}>
      <p className="ds-sr">{summaryOf(type, state, marks)}</p>
      {type === 'linked-list' && state.values.length === 0 ? (
        <Empty>The list is empty. Prepend or append a value to start it.</Empty>
      ) : (
        <View state={state} marks={marks} detail={detail} type={type} />
      )}
    </div>
  );
}

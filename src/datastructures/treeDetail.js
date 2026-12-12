/* The tree frame readout, as data.
 *
 * `treeDetailRows` only formats what the operation model already put in
 * `frame.detail`. It never walks the tree, adds heights or derives a balance
 * factor: if a number is wrong, the engine is wrong, and the readout cannot
 * hide it behind a second calculation. Keeping the mapping out of the JSX is
 * what makes it testable without a browser.
 */

const ROLE_LABELS = { z: 'z', y: 'y', x: 'x' };

/** `left at 3 (5 → 2)`, or `left at 3 (root → 2)` when the pivot was the root. */
function rotationText(rotation) {
  const from = rotation.from === null || rotation.from === undefined ? 'root' : rotation.from;
  return `${rotation.kind} at ${rotation.pivot} (${from} → ${rotation.to})`;
}

function rolesText(roles) {
  return Object.entries(roles)
    .filter(([role]) => ROLE_LABELS[role])
    .map(([role, id]) => `${ROLE_LABELS[role]} ${id}`)
    .join(' · ');
}

/** The delete classification is `kind` on the target and delete frames. */
function deleteCase(detail) {
  if (detail.deleteCase !== undefined) return detail.deleteCase;
  if (detail.phase === 'target' || detail.phase === 'delete') return detail.kind;
  return undefined;
}

/**
 * Rows for the step readout, in a stable order. An absent field is omitted
 * rather than shown as "undefined"; a zero height or balance is shown.
 */
export function treeDetailRows(detail) {
  if (!detail || detail.phase === undefined) return [];
  const rows = [];
  const add = (term, value) => {
    if (value !== undefined && value !== null && value !== '') rows.push({ term, value: String(value) });
  };

  add('Phase', detail.phase);
  add('Case', detail.case);
  add('Roles', detail.roles ? rolesText(detail.roles) : undefined);
  add('Rotation', detail.rotation ? rotationText(detail.rotation) : undefined);
  add('Delete case', deleteCase(detail));
  add(
    'Path',
    Array.isArray(detail.path) && detail.path.length ? detail.path.join(' → ') : undefined,
  );
  add('Height', typeof detail.height === 'number' ? detail.height : undefined);
  add('Balance', typeof detail.balance === 'number' ? detail.balance : undefined);
  add('Depth', typeof detail.depth === 'number' ? detail.depth : undefined);
  add('Levels left', typeof detail.remaining === 'number' ? detail.remaining : undefined);
  add('Rotations', typeof detail.rotations === 'number' ? detail.rotations : undefined);

  return rows;
}

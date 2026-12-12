// Every colour the UI paints comes from tokens.css, because only tokens.css
// is measured by contrast.test.mjs for both themes: a raw colour anywhere
// else would bypass the palette, the contrast test and the theme switch at
// once. This is the guard - no hex, rgb(), rgba(), hsl() or hsla() in src
// outside tokens.css - with a tiny allow-list of justified exceptions.

import test from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, '..');

/** Justified exceptions, each naming the file (relative to src/), the lines
 *  it covers, and why that colour is allowed to be raw. */
const ALLOW = [
  {
    file: 'pages/home.css',
    line: /mask-image:/,
    why: '#000 in a mask-image ramp is mask opacity, not a painted colour - only the alpha channel is read',
  },
];

const HEX = /#[0-9a-fA-F]{3,8}\b/;
const FN = /\b(?:rgba?|hsla?)\(/;

/** Every .css/.jsx/.js under src/, minus tokens.css (the one file allowed
 *  to name colours). Test files are .mjs and are outside this rule's scope. */
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (entry.name === 'tokens.css') return [];
    return /\.(?:css|jsx|js)$/.test(entry.name) ? [path] : [];
  });
}

test('no raw colour appears in src outside tokens.css', () => {
  // An exception without a stated reason is a hole, not an exception.
  for (const entry of ALLOW) {
    assert.ok(entry.why && entry.why.length > 10, `allow-list entry for ${entry.file} needs a why`);
  }

  const hits = [];
  for (const file of sourceFiles(srcRoot)) {
    const rel = relative(srcRoot, file).replace(/\\/g, '/');
    const exceptions = ALLOW.filter((entry) => entry.file === rel);
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      if (exceptions.some((entry) => entry.line.test(line))) return;
      const where = `${rel}:${index + 1}`;
      if (HEX.test(line)) hits.push(`${where} raw hex - ${line.trim()}`);
      if (FN.test(line)) hits.push(`${where} raw colour function - ${line.trim()}`);
    });
  }
  assert.deepEqual(
    hits,
    [],
    `raw colours outside tokens.css (move them to a token):\n${hits.join('\n')}\n`,
  );
});

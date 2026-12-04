/**
 * Contrast check for the foreground tokens in src/app/globals.css.
 *
 * Reads the tokens straight out of the stylesheet rather than repeating them,
 * so the numbers in the comment beside them can be re-derived after any edit:
 *
 *   node scripts/contrast.mjs
 *
 * Each foreground is measured against `--surface-2`, the lightest surface a
 * light-theme foreground has to sit on (and the lightest background a
 * dark-theme one does). That is the binding case: anything that clears it
 * clears `--surface` and `--bg` as well. Exits non-zero if a foreground that
 * carries body text falls under WCAG AA's 4.5:1.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, '..', 'src', 'app', 'globals.css'), 'utf8');

/** The `:root { … }` and `:root[data-theme='dark'] { … }` blocks, in order. */
function blockAfter(marker) {
  const i = css.indexOf(marker);
  if (i < 0) throw new Error(`no block for ${marker}`);
  return css.slice(i, css.indexOf('}', i));
}
function tokens(block) {
  const out = {};
  for (const [, name, triple] of block.matchAll(/--([\w-]+):\s*([\d\s]+);/g)) {
    out[name] = triple.trim().split(/\s+/).map(Number);
  }
  return out;
}

const channel = (v) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA = 4.5;
const themes = [
  ['light', tokens(blockAfter(':root {'))],
  ['dark', tokens(blockAfter(":root[data-theme='dark']"))],
];

let failed = false;
for (const [name, t] of themes) {
  console.log(`\n${name} — against --surface-2 (${t['surface-2'].join(' ')})`);
  for (const fg of ['fg', 'fg-muted', 'fg-subtle']) {
    const r = ratio(t[fg], t['surface-2']);
    const ok = r >= AA;
    if (!ok) failed = true;
    console.log(`  --${fg.padEnd(10)} ${r.toFixed(2)}:1  ${ok ? 'pass' : 'FAIL'}`);
  }
  // The ramp must stay ordered, or "subtle" stops meaning quieter.
  const [f, m, s] = ['fg', 'fg-muted', 'fg-subtle'].map((k) => ratio(t[k], t['surface-2']));
  if (!(f > m && m > s)) {
    failed = true;
    console.log('  FAIL ramp out of order: fg > fg-muted > fg-subtle expected');
  }
}
console.log('');
process.exit(failed ? 1 : 0);

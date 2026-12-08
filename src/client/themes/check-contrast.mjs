import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const indexCss = readFileSync(join(here, '..', 'index.css'), 'utf8');

const TEXT = 4.5;
const UI = 3;

const PAIRS = [
  ['color-ink', 'color-canvas', TEXT],
  ['color-ink', 'color-surface', TEXT],
  ['color-ink', 'color-subtle', TEXT],
  ['color-ink', 'glass', TEXT],
  ['color-faint', 'color-canvas', TEXT],
  ['color-faint', 'color-surface', TEXT],
  ['muted-foreground', 'color-canvas', TEXT],
  ['muted-foreground', 'color-surface', TEXT],
  ['muted-foreground', 'muted', TEXT],
  ['foreground', 'background', TEXT],
  ['card-foreground', 'card', TEXT],
  ['popover-foreground', 'popover', TEXT],
  ['primary-foreground', 'primary', TEXT],
  ['secondary-foreground', 'secondary', TEXT],
  ['accent-foreground', 'accent', TEXT],
  ['color-subtle', 'color-ink', TEXT],
  ['color-on-ink-soft', 'color-ink', TEXT],
  ['color-on-ink-muted', 'color-ink', TEXT],
  ['color-up', 'color-up-soft', TEXT],
  ['color-warn', 'color-warn-soft', TEXT],
  ['color-down', 'color-down-soft', TEXT],
  ['color-danger', 'color-danger-soft', TEXT],
  ['color-up', 'color-surface', TEXT],
  ['color-warn', 'color-surface', TEXT],
  ['color-down', 'color-surface', TEXT],
  ['color-ink', 'color-raised', TEXT],
  ['color-ink', 'color-well-hover', TEXT],
  ['secondary-foreground', 'color-secondary-hover', TEXT],
  ['destructive-foreground', 'destructive', TEXT],
  ['destructive-foreground', 'color-destructive-hover', TEXT],
  ['destructive-foreground', 'color-danger', TEXT],
  ['color-on-ink-up', 'color-ink', UI],
  ['ring', 'color-canvas', UI],
  ['ring', 'color-surface', UI],
];

function block(css, opener) {
  const start = css.indexOf(opener);
  if (start < 0) return '';
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i);
  }
  return '';
}

function vars(text) {
  const out = {};
  for (const m of text.matchAll(/--([\w-]+):\s*([^;{}]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

function parse(value) {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  const rgb = value.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+%?))?\s*\)$/);
  if (rgb) {
    const a = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
    return [+rgb[1], +rgb[2], +rgb[3], a];
  }
  throw new Error('Unsupported color: ' + value);
}

function over(top, bottom) {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1);
}

function luminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const base = { ...vars(block(indexCss, '@theme {')), ...vars(block(indexCss, '\n:root {')) };

const themes = { corbel: base };
for (const file of readdirSync(here).filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(join(here, file), 'utf8');
  for (const m of css.matchAll(/\[data-theme="([\w-]+)"\]/g)) {
    themes[m[1]] = { ...base, ...vars(block(css, m[0])) };
  }
}

let failed = 0;
for (const [name, tokens] of Object.entries(themes)) {
  const canvas = parse(tokens['color-canvas']);
  const color = (key) => {
    if (key === 'glass') return over(parse(tokens['color-glass']), canvas);
    if (!(key in tokens)) throw new Error(name + ' is missing --' + key);
    return over(parse(tokens[key]), canvas);
  };
  console.log('\n' + name);
  for (const [fg, bg, min] of PAIRS) {
    const r = ratio(color(fg), color(bg));
    const ok = r >= min;
    if (!ok) failed++;
    console.log((ok ? '  pass ' : '  FAIL ') + r.toFixed(2).padStart(6) + '  ' + fg + ' on ' + bg + ' (min ' + min + ')');
  }
}

if (failed) {
  console.error('\n' + failed + ' pair(s) below WCAG AA');
  process.exit(1);
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveTheme, DEFAULT_THEME, THEME_VARIABLES, themeToCssVariables, themeVariables } from '../src/theme.js';
import { inlineRules } from '../src/inline.js';
import { readBack } from './helpers.js';
import { FIXTURES } from './fixtures.js';
import { rcl } from './paths.js';

// Same rule as SmoothTheme.IsSafe / IsSafeName (C#).
const UNSAFE = {
  accent: 'red; background:url(x)',
  text: '#111111',
  radius: '   ',
  font: 'a<script>',
  muted: String.fromCharCode(0x85), // whitespace for C# string.IsNullOrWhiteSpace
  gap: 12,
  border: '#abcdef',
  monoFont: 'x\\62 y',
  bogus: 'ignored',
  constructor: 'red',
  variants: {
    'x"y': { bg: '#000', fg: '#000', border: '#000' },
    Info: { bg: '#000' },
    constructor: { bg: '#123456' },
    info: { bg: '#fff}body{color:red', fg: '#0000ff', border: null },
    brand: { bg: '#ff00ff' },
    danger: 'not an object',
  },
};
const UNSAFE_STRINGS = ['url(x)', 'x"y', 'body{color:red', '<script>', '\\62', 'ignored'];

test('unsafe top-level values fall back to the defaults, safe ones apply', () => {
  const t = resolveTheme(UNSAFE);
  assert.equal(t.accent, DEFAULT_THEME.accent);
  assert.equal(t.radius, DEFAULT_THEME.radius);
  assert.equal(t.font, DEFAULT_THEME.font);
  assert.equal(t.muted, DEFAULT_THEME.muted);
  assert.equal(t.gap, DEFAULT_THEME.gap);
  assert.equal(t.monoFont, DEFAULT_THEME.monoFont);
  assert.equal(t.text, '#111111');
  assert.equal(t.border, '#abcdef');
  assert.ok(!('bogus' in t));
  assert.ok(!Object.prototype.hasOwnProperty.call(t, 'constructor'));
});

test('variants: unsafe names are ignored, each colour is filtered on its own', () => {
  const t = resolveTheme(UNSAFE);
  assert.ok(!('x"y' in t.variants));
  assert.ok(!('Info' in t.variants));
  assert.deepEqual(t.variants.info, { ...DEFAULT_THEME.variants.info, fg: '#0000ff' });
  assert.deepEqual(t.variants.brand, { ...DEFAULT_THEME.variants.neutral, bg: '#ff00ff' });
  assert.deepEqual(t.variants.constructor, { ...DEFAULT_THEME.variants.neutral, bg: '#123456' });
  assert.equal(t.variants.danger, DEFAULT_THEME.variants.danger);
  assert.notEqual(DEFAULT_THEME.variants.info.fg, '#0000ff', 'defaults are not mutated');
});

test('each unsafe value is rejected', () => {
  for (const v of ['red; x', '#fff}', 'a<b', 'a>b', 'a{b', 'a\\b', '', '  ', null, 42]) {
    assert.equal(resolveTheme({ accent: v }).accent, DEFAULT_THEME.accent, JSON.stringify(v));
  }
});

test('a valid theme applies in full', () => {
  const t = resolveTheme({ accent: '#e11d48', font: 'Inter, sans-serif', variants: { success: { bg: '#e0ffe0', fg: '#006600', border: '#99cc99' } } });
  assert.equal(t.accent, '#e11d48');
  assert.equal(t.font, 'Inter, sans-serif');
  assert.deepEqual(t.variants.success, { bg: '#e0ffe0', fg: '#006600', border: '#99cc99' });
});

test('inline rules and inline-mode HTML contain none of the unsafe values', () => {
  const css = inlineRules(resolveTheme(UNSAFE)).map(([, rule]) => rule).join('\n');
  const infoBadge = '<p><span class="se-badge se-badge--info" data-variant="info">Info</span></p>';
  const html = readBack(Object.values(FIXTURES).join('') + infoBadge, { outputMode: 'inline', theme: UNSAFE });
  assert.match(html, /#111111/);
  assert.match(html, /#0000ff/);
  for (const s of UNSAFE_STRINGS) {
    assert.ok(!css.includes(s), `inline rules contain ${s}`);
    assert.ok(!html.includes(s), `inline HTML contains ${s}`);
  }
});

// --- Defaults vs smooth-content.css -------------------------------------------------------------------

const css = readFileSync(new URL('../styles/smooth-content.css', import.meta.url), 'utf8');
const kebab = (key) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The --se-* declarations of the :root block, in order. */
function rootVariables() {
  const block = css.match(/:root\s*\{([^}]*)\}/);
  assert.ok(block, ':root block not found in styles/smooth-content.css');
  const body = block[1].replace(/\/\*[\s\S]*?\*\//g, '');
  return [...body.matchAll(/(--se-[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);
}

test('DEFAULT_THEME equals the :root defaults of smooth-content.css (font inherits)', () => {
  const expected = [];
  for (const [key, value] of Object.entries(DEFAULT_THEME)) {
    if (key === 'variants' || key === 'font') continue;
    expected.push([`--se-${kebab(key)}`, value]);
  }
  for (const [name, colors] of Object.entries(DEFAULT_THEME.variants)) {
    for (const part of ['bg', 'fg', 'border']) expected.push([`--se-${name}-${part}`, colors[part]]);
  }
  assert.deepEqual(new Map(rootVariables()), new Map(expected));
  assert.equal(rootVariables().length, expected.length, 'no duplicate or extra variables');
  assert.equal(DEFAULT_THEME.font, 'inherit');
  assert.match(css, /\.se-content\s*\{[^}]*font-family:\s*var\(--se-font,\s*inherit\)/);
});

test('THEME_VARIABLES maps every DEFAULT_THEME key except variants to its kebab-case name', () => {
  const keys = Object.keys(DEFAULT_THEME).filter((k) => k !== 'variants');
  assert.deepEqual(THEME_VARIABLES.map(([k]) => k), keys);
  for (const [key, name] of THEME_VARIABLES) assert.equal(name, kebab(key));
});

test('SmoothTheme.cs has a property for every DEFAULT_THEME key, plus Variants', () => {
  const all = readFileSync(new URL('SmoothTheme.cs', rcl), 'utf8');
  const cs = all.slice(all.indexOf('public sealed class SmoothTheme'), all.indexOf('public sealed class SmoothVariantColors'));
  const props = [...cs.matchAll(/public string\? (\w+) \{ get; set; \}/g)].map((m) => m[1][0].toLowerCase() + m[1].slice(1));
  assert.deepEqual(props, Object.keys(DEFAULT_THEME).filter((k) => k !== 'variants'));
  assert.match(cs, /public Dictionary<string, SmoothVariantColors>\? Variants \{ get; set; \}/);
});

// --- themeToCssVariables: shared vectors and JS-only cases ----------------------------------------------

const vectors = JSON.parse(readFileSync(new URL('../spec/theme-vectors.json', import.meta.url), 'utf8'));

test('theme-vectors.json is loaded', () => {
  assert.ok(vectors.vectors.length >= 5);
});

for (const v of vectors.vectors) {
  test(`theme-vectors.json: ${v.note}`, () => {
    assert.equal(themeToCssVariables(v.theme), v.expected);
  });
}

test('themeToCssVariables: JS-only inputs (numbers, undefined, non-object variants, __proto__ from JSON.parse)', () => {
  assert.equal(themeToCssVariables(undefined), '');
  assert.equal(themeToCssVariables(null), '');
  assert.equal(themeToCssVariables('x'), '');
  assert.equal(themeToCssVariables({ gap: 12, radius: undefined, text: '#000' }), '--se-text:#000;');
  assert.equal(themeToCssVariables({ variants: 'x' }), '');
  assert.equal(themeToCssVariables({ variants: [{ bg: '#000' }] }), '');
  assert.equal(themeToCssVariables({ variants: { info: 'x', note: { bg: 5, fg: '#111' } } }), '--se-note-fg:#111;');
  const parsed = JSON.parse('{"__proto__": {"text": "#f00"}, "variants": {"__proto__": {"bg": "#f00"}, "info": {"bg": "#00f"}}}');
  assert.equal(themeToCssVariables(parsed), '--se-info-bg:#00f;');
  assert.equal(themeToCssVariables(Object.create({ accent: 'red' })), '', 'inherited keys are ignored');
});

test('themeVariables gives the same pairs as themeToCssVariables', () => {
  const theme = vectors.vectors[1].theme;
  assert.equal(themeVariables(theme).map(([n, v]) => `${n}:${v};`).join(''), themeToCssVariables(theme));
});

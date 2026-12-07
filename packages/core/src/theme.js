// Default theme. Keep these values in sync with the --se-* defaults at the top of
// styles/smooth-content.css (class mode reads the CSS, inline mode reads this); test/theme.test.js compares them.

export const DEFAULT_THEME = {
  text: '#1f2328',
  muted: '#59636e',
  border: '#d8dee4',
  borderStrong: '#9aa4b0',
  surface: '#ffffff',
  surfaceAlt: '#f6f8fa',
  accent: '#2563eb',
  radius: '12px',
  font: 'inherit',
  monoFont: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  gap: '8px',
  variants: {
    neutral: { bg: '#eef1f4', fg: '#3d4451', border: '#d3d9e0' },
    note: { bg: '#f6f8fa', fg: '#3d4451', border: '#d8dee4' },
    info: { bg: '#e8f0fe', fg: '#1d4ed8', border: '#bcd0fb' },
    success: { bg: '#e4f6ea', fg: '#12723a', border: '#b5e2c4' },
    warning: { bg: '#fdf1dc', fg: '#8a5300', border: '#f2d29b' },
    danger: { bg: '#fde8e8', fg: '#b42318', border: '#f5c2c0' },
    accent: { bg: '#eeebff', fg: '#5b3fd1', border: '#d2caff' },
  },
};

// Safety filter (isSafeCssValue). Mirrors SmoothTheme.IsSafe / IsSafeName (src/SmoothEditor/SmoothTheme.cs); keep the two in agreement.
// A value is used only when it is a string that is not empty or whitespace (as C# string.IsNullOrWhiteSpace)
// and has none of ; { } < > \ . Otherwise the default stays. Variant names must be [a-z0-9-]+.

/** The characters C# char.IsWhiteSpace accepts (JS \s differs on U+0085 and U+FEFF). */
function isWhiteSpace(c) {
  return (
    (c >= 0x09 && c <= 0x0d) ||
    c === 0x20 ||
    c === 0x85 ||
    c === 0xa0 ||
    c === 0x1680 ||
    (c >= 0x2000 && c <= 0x200a) ||
    c === 0x2028 ||
    c === 0x2029 ||
    c === 0x202f ||
    c === 0x205f ||
    c === 0x3000
  );
}

/** The CSS value safety rule above. Internal: the editor also applies it to minHeight; not exported from index.js. */
export function isSafeCssValue(value) {
  if (typeof value !== 'string' || /[;{}<>\\]/.test(value)) return false;
  for (let i = 0; i < value.length; i++) if (!isWhiteSpace(value.charCodeAt(i))) return true;
  return false; // empty or whitespace only
}

const isSafeName = (name) => /^[a-z0-9-]+$/.test(name);
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/** Merges a partial theme (from the Blazor SmoothTheme parameter) over the defaults, skipping unsafe values. */
export function resolveTheme(partial) {
  const t = { ...DEFAULT_THEME, variants: { ...DEFAULT_THEME.variants } };
  if (!partial || typeof partial !== 'object') return t;
  for (const [key, value] of Object.entries(partial)) {
    if (key === 'variants') {
      if (!value || typeof value !== 'object') continue;
      for (const [name, colors] of Object.entries(value)) {
        if (!colors || typeof colors !== 'object' || !isSafeName(name)) continue;
        const base = has(t.variants, name) ? t.variants[name] : DEFAULT_THEME.variants.neutral;
        const merged = { ...base };
        for (const part of ['bg', 'fg', 'border']) if (isSafeCssValue(colors[part])) merged[part] = colors[part];
        t.variants[name] = merged;
      }
    } else if (has(DEFAULT_THEME, key) && isSafeCssValue(value)) {
      t[key] = value;
    }
  }
  return t;
}

/** Theme key → CSS variable name (without the `--se-` prefix), in the order SmoothTheme.ToCssVariables() writes them. */
export const THEME_VARIABLES = Object.freeze([
  ['text', 'text'],
  ['muted', 'muted'],
  ['border', 'border'],
  ['borderStrong', 'border-strong'],
  ['surface', 'surface'],
  ['surfaceAlt', 'surface-alt'],
  ['accent', 'accent'],
  ['radius', 'radius'],
  ['font', 'font'],
  ['monoFont', 'mono-font'],
  ['gap', 'gap'],
].map((pair) => Object.freeze(pair)));

/**
 * The `--se-*` variables of a PARTIAL theme (defaults are not merged), as [name, value] pairs: the top-level
 * keys in THEME_VARIABLES order, then each variant in key order with -bg, -fg and -border. Unsafe values,
 * unsafe variant names and non-object colours are skipped. Mirrors SmoothTheme.ToCssVariables() (C#);
 * both pass spec/theme-vectors.json.
 */
export function themeVariables(theme) {
  const out = [];
  if (!theme || typeof theme !== 'object') return out;
  for (const [key, name] of THEME_VARIABLES) if (has(theme, key) && isSafeCssValue(theme[key])) out.push([`--se-${name}`, theme[key]]);
  const variants = has(theme, 'variants') ? theme.variants : null;
  if (variants && typeof variants === 'object' && !Array.isArray(variants)) {
    for (const [name, colors] of Object.entries(variants)) {
      if (!colors || typeof colors !== 'object' || !isSafeName(name)) continue;
      for (const part of ['bg', 'fg', 'border']) if (isSafeCssValue(colors[part])) out.push([`--se-${name}-${part}`, colors[part]]);
    }
  }
  return out;
}

/** The theme as a `style` attribute value: `--se-name:value;` for each variable of themeVariables(), or ''. */
export function themeToCssVariables(theme) {
  return themeVariables(theme)
    .map(([name, value]) => `${name}:${value};`)
    .join('');
}

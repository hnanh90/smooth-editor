// UI texts. The locale files are the single source: every label under the camelCase name of its
// SmoothEditorLabels property (C#, generated from these files by `npm run gen`).
import en from '../locales/en.json' with { type: 'json' };
import vi from '../locales/vi.json' with { type: 'json' };

export { formatLabel } from './format.js';

/** Built-in label sets: `locales.en` (the default) and `locales.vi`. */
export const locales = Object.freeze({ en: Object.freeze({ ...en }), vi: Object.freeze({ ...vi }) });

/**
 * The full, frozen label set for an option value:
 * - undefined or 'en' → English; 'vi' → Vietnamese; any other code → English;
 * - an object → English, overridden by its known keys whose values are strings (others are ignored).
 *   To start from Vietnamese, pass `{ ...locales.vi, save: '…' }`.
 */
export function resolveLabels(value) {
  if (value && typeof value === 'object') {
    const out = { ...locales.en };
    for (const key of Object.keys(locales.en)) {
      if (Object.prototype.hasOwnProperty.call(value, key) && typeof value[key] === 'string') out[key] = value[key];
    }
    return Object.freeze(out);
  }
  return value === 'vi' ? locales.vi : locales.en;
}

/** The label of a badge or callout variant (`variantInfo` for 'info'); the name itself when there is none. */
export function variantLabel(labels, name) {
  const key = `variant${String(name).charAt(0).toUpperCase()}${String(name).slice(1)}`;
  return typeof labels?.[key] === 'string' ? labels[key] : name;
}

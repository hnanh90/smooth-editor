// The values a built-in dialog edits: fromAttrs() turns a block's attrs into dialog state, toAttrs() turns the
// state back into attrs for ctx.apply() (the block's own dialog.clean runs after that, in the editor).

import { BADGE_VARIANTS, GRID_ALIGNS, GRID_WIDTHS, MEDIA_SIDES, MEDIA_SIZES, SLIDER_RATIOS } from '../../enums.js';
import { clampInt } from '../../util.js';
import { TABLE_MAX_COLUMNS, TABLE_MAX_ROWS } from '../../blocks/table.js';

const str = (v) => (typeof v === 'string' ? v : '');
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
const isBlank = (v) => String(v ?? '').trim() === '';

/** Autoplay seconds shown for a stored value in ms: whole seconds, 0–60. */
export const secondsOf = (ms) => Math.min(60, Math.max(0, Math.floor((Number(ms) || 0) / 1000)));

/** An item row: { src, alt, caption } strings. */
export const emptyItem = () => ({ src: '', alt: '', caption: '' });

function readItems(items) {
  const list = Array.isArray(items)
    ? items
        .filter((it) => it && typeof it === 'object' && !Array.isArray(it))
        .map((it) => ({ src: str(it.src), alt: str(it.alt), caption: str(it.caption) }))
    : [];
  // The dialog starts with one empty row to type into.
  if (!list.length) list.push(emptyItem());
  return list;
}

/** Rows with a non-blank src, each field trimmed. */
export function cleanRows(items) {
  return (items ?? [])
    .filter((it) => !isBlank(it?.src))
    .map((it) => ({ src: String(it.src).trim(), alt: String(it.alt ?? '').trim(), caption: String(it.caption ?? '').trim() }));
}

/**
 * Dialog state for `type` from the attrs the dialog opened with. Unknown or missing values fall back to the
 * defaults; image grid and slider get one empty row when they have no items.
 */
export function fromAttrs(type, attrs) {
  const a = attrs && typeof attrs === 'object' ? attrs : {};
  switch (type) {
    case 'link':
      return { href: str(a.href), text: '' };
    case 'badge':
      return { text: str(a.text), variant: pick(a.variant, BADGE_VARIANTS, 'success') };
    case 'media':
      return {
        src: str(a.src),
        alt: str(a.alt),
        side: pick(a.side, MEDIA_SIDES, 'left'),
        size: pick(a.size, MEDIA_SIZES, 'md'),
      };
    case 'imageGrid': {
      const width = Number.parseInt(a.width, 10);
      return {
        items: readItems(a.items),
        columns: clampInt(a.columns, 1, 4, 3),
        width: GRID_WIDTHS.includes(width) ? width : 100,
        align: pick(a.align, GRID_ALIGNS, 'left'),
      };
    }
    case 'table':
      return {
        layout: a.layout === true,
        columns: clampInt(a.columns, 1, TABLE_MAX_COLUMNS, 3),
        rows: clampInt(a.rows, 1, TABLE_MAX_ROWS, 3),
        header: typeof a.header === 'boolean' ? a.header : true,
      };
    case 'slider': {
      const ms = Number.parseInt(a.autoplay, 10);
      const autoplayMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
      return {
        items: readItems(a.items),
        ratio: pick(a.ratio, SLIDER_RATIOS, '16/9'),
        seconds: secondsOf(autoplayMs),
        autoplayMs,
      };
    }
    default:
      return {};
  }
}

/** The attrs to apply for the dialog state. */
export function toAttrs(type, state) {
  const s = state ?? {};
  const trim = (v) => String(v ?? '').trim();
  switch (type) {
    case 'link':
      return { href: trim(s.href), text: trim(s.text) };
    case 'badge':
      return { text: trim(s.text), variant: s.variant };
    case 'media':
      return { src: trim(s.src), alt: trim(s.alt), side: s.side, size: s.size };
    case 'imageGrid':
      return { items: cleanRows(s.items), columns: s.columns, width: s.width, align: s.align };
    case 'table':
      // Rows typed out of range are clamped (1–20); a blank or non-numeric entry gives the default.
      return {
        layout: s.layout === true,
        columns: clampInt(s.columns, 1, TABLE_MAX_COLUMNS, 3),
        rows: clampInt(s.rows, 1, TABLE_MAX_ROWS, 3),
        header: !!s.header,
      };
    case 'slider': {
      // A non-numeric entry counts as 0; the field is 0–60 seconds. An untouched field keeps the stored value,
      // so a slider saved with 2500 ms is not rounded down.
      const seconds = clampInt(s.seconds, 0, 60, 0);
      const autoplay = seconds === secondsOf(s.autoplayMs) ? Number(s.autoplayMs) || 0 : seconds * 1000;
      return { items: cleanRows(s.items), ratio: s.ratio, autoplay };
    }
    default:
      return {};
  }
}

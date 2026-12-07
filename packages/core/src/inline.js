// Inline output mode: copies the content styles onto each element's style attribute,
// so the HTML keeps its look anywhere (another site, a newsletter, a CMS without our CSS).
// Rules mirror smooth-content.css; anything that needs a media query or ::before
// (step number circles, slider buttons) degrades to a plain version here.
// Single-image grid widths (se-image-grid--w-*): class mode goes full width below 561px; inline mode has no
// media query, so it keeps the percentage width on every screen (w-25 keeps its 160px minimum, capped at 100%).
// Column-layout tables (se-table--layout): class mode stacks the cells below 601px; inline mode wraps them by width
// instead (each column at least 180px, so a phone shows one column).

const gridCols = (n, min, gap) =>
  n === 1
    ? '1fr'
    : `repeat(auto-fit, minmax(min(100%, max(${min}px, calc((100% - ${n} * ${gap}) / ${n}))), 1fr))`;

export function inlineRules(t) {
  const v = t.variants;
  const rules = [
    ['p', 'margin: 0 0 1em; line-height: 1.7;'],
    ['h2', 'font-size: 1.5em; font-weight: 600; line-height: 1.3; margin: 1.6em 0 0.6em;'],
    ['h3', 'font-size: 1.25em; font-weight: 600; line-height: 1.35; margin: 1.4em 0 0.5em;'],
    ['h4', 'font-size: 1.1em; font-weight: 600; line-height: 1.4; margin: 1.2em 0 0.4em;'],
    ['a', `color: ${t.accent}; text-decoration: underline;`],
    ['blockquote', `margin: 1.2em 0; padding: 0.2em 0 0.2em 1em; border-left: 3px solid ${t.border}; color: ${t.muted};`],
    ['ul, ol:not(.se-steps)', 'margin: 0 0 1em; padding-left: 1.5em;'],
    ['li > p', 'margin: 0 0 0.3em;'],
    ['hr', `border: 0; border-top: 1px solid ${t.border}; margin: 2em 0;`],
    ['code', `font-family: ${t.monoFont}; font-size: 0.9em; background: ${t.surfaceAlt}; padding: 0.1em 0.35em; border-radius: 4px;`],
    ['pre', `font-family: ${t.monoFont}; background: ${t.surfaceAlt}; padding: 0.9em 1.1em; border-radius: ${t.radius}; overflow-x: auto;`],

    ['.se-badge', 'display: inline-block; padding: 0 0.65em; border-radius: 9999px; font-size: 0.75em; font-weight: 500; line-height: 1.9; vertical-align: 0.1em; white-space: nowrap;'],

    ['.se-callout', `margin: 1.2em 0; padding: 0.9em 1.1em; border-radius: ${t.radius}; border: 1px solid ${t.border}; color: ${t.text};`],
    ['.se-callout > :last-child', 'margin-bottom: 0;'],

    ['.se-steps', 'list-style: decimal; margin: 1.2em 0; padding-left: 1.6em;'],
    ['.se-step', 'margin: 0 0 1em; padding-left: 0.4em;'],
    ['.se-step__title', 'font-weight: 600; line-height: 1.5;'],
    ['.se-step > p', `margin: 0.25em 0 0; padding-left: 0.9em; border-left: 2px solid ${t.border}; color: ${t.muted};`],

    ['.se-image-grid', `display: grid; gap: ${t.gap}; margin: 1.2em 0;`],
    ['.se-image-grid--cols-1', `grid-template-columns: ${gridCols(1)};`],
    ['.se-image-grid--w-75', 'width: 75%;'],
    ['.se-image-grid--w-50', 'width: 50%;'],
    ['.se-image-grid--w-25', 'width: 25%; min-width: min(100%, 160px);'],
    ['.se-image-grid--align-center', 'margin-left: auto; margin-right: auto;'],
    ['.se-image-grid--align-right', 'margin-left: auto;'],
    ['.se-image-grid--cols-2', `grid-template-columns: ${gridCols(2, 240, t.gap)};`],
    ['.se-image-grid--cols-3', `grid-template-columns: ${gridCols(3, 180, t.gap)};`],
    ['.se-image-grid--cols-4', `grid-template-columns: ${gridCols(4, 140, t.gap)};`],
    ['.se-figure', 'margin: 0;'],
    ['.se-figure img', `display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: ${t.radius}; background: ${t.surfaceAlt};`],
    ['.se-image-grid--cols-1 .se-figure img', 'aspect-ratio: auto;'],
    ['.se-figure__caption', `margin-top: 0.4em; font-size: 0.85em; line-height: 1.5; color: ${t.muted}; text-align: center;`],

    ['.se-media', `display: flex; flex-wrap: wrap; align-items: flex-start; gap: 1em 1.25em; margin: 1.2em 0;`],
    ['.se-media--right', 'flex-direction: row-reverse; justify-content: flex-end;'],
    ['.se-media__image', 'margin: 0; flex: 0 0 160px; max-width: 100%;'],
    ['.se-media--sm .se-media__image', 'flex-basis: 96px;'],
    ['.se-media--lg .se-media__image', 'flex-basis: 240px;'],
    ['.se-media__image img', `display: block; width: 100%; height: auto; aspect-ratio: 1 / 1; object-fit: cover; border-radius: ${t.radius}; background: ${t.surfaceAlt};`],
    ['.se-media__body', 'flex: 1 1 12em; min-width: 0;'],
    ['.se-media__body > :first-child', 'margin-top: 0;'],
    ['.se-media__body > :last-child', 'margin-bottom: 0;'],

    ['.se-slider', 'margin: 1.2em 0; position: relative;'],
    ['.se-slider__track', `display: flex; overflow-x: auto; scroll-snap-type: x mandatory; border-radius: ${t.radius}; background: ${t.surfaceAlt};`],
    ['.se-slide', 'flex: 0 0 100%; margin: 0; scroll-snap-align: start;'],
    ['.se-slide img', 'display: block; width: 100%; height: auto; object-fit: cover;'],
    ['.se-slider[data-ratio="16/9"] .se-slide img', 'aspect-ratio: 16 / 9;'],
    ['.se-slider[data-ratio="4/3"] .se-slide img', 'aspect-ratio: 4 / 3;'],
    ['.se-slider[data-ratio="3/2"] .se-slide img', 'aspect-ratio: 3 / 2;'],
    ['.se-slider[data-ratio="1/1"] .se-slide img', 'aspect-ratio: 1 / 1;'],
    ['.se-slide .se-figure__caption', 'padding: 0 1em 0.6em;'],

    ['.se-table', 'width: 100%; border-collapse: collapse; font-size: 0.9em; line-height: 1.45; margin: 1.2em 0;'],
    ['.se-table th, .se-table td', `padding: 0.55em 0.75em 0.55em 0; text-align: left; vertical-align: top; border-bottom: 1px solid ${t.border};`],
    ['.se-table th', `font-weight: 600; border-bottom-color: ${t.borderStrong};`],
    ['.se-table p', 'margin: 0;'],
    ['.se-table--layout', 'display: block; font-size: 1em; line-height: inherit;'],
    ['.se-table--layout > colgroup', 'display: none;'],
    ['.se-table--layout > tbody', 'display: block;'],
    ['.se-table--layout > tbody > tr', 'display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: 1.5em;'],
    ['.se-table--layout > tbody > tr + tr', 'margin-top: 1.5em;'],
    ['.se-table--layout > tbody > tr > td, .se-table--layout > tbody > tr > th', 'display: flex; flex-direction: column; gap: 0.6em; min-width: 0; padding: 0; border: 0; font-weight: inherit;'],
    ['.se-table--layout > tbody > tr > td > *, .se-table--layout > tbody > tr > th > *', 'margin: 0;'],
  ];

  for (const [name, c] of Object.entries(v)) {
    rules.push([`.se-badge--${name}`, `background: ${c.bg}; color: ${c.fg};`]);
    rules.push([`.se-callout--${name}`, `background: ${c.bg}; border-color: ${c.border};`]);
  }
  return rules;
}

/** Returns html with the theme's styles written into style attributes. Later rules win. */
export function inlineHtml(html, theme, { keepClasses = true } = {}) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const root = tpl.content;
  const styles = new Map();

  for (const [selector, css] of inlineRules(theme)) {
    for (const el of root.querySelectorAll(selector)) {
      styles.set(el, (styles.get(el) ?? '') + css + ' ');
    }
  }
  for (const [el, css] of styles) {
    // Styles the editor itself wrote (e.g. table column widths) stay last so they win.
    const own = el.getAttribute('style');
    el.setAttribute('style', (css + (own ?? '')).trim());
  }
  if (!keepClasses) {
    for (const el of root.querySelectorAll('[class]')) el.removeAttribute('class');
  }
  return tpl.innerHTML;
}

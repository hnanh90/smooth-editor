// Toolbar and dialog icons: 24×24 stroke SVGs that inherit currentColor. test/icons.test.js checks that every icon
// is used and every used icon exists. Icons are plain data, so importing this module touches no DOM.

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Attributes of every icon's <svg> element. */
export const SVG_ATTRS = Object.freeze({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '2',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
});

/** Icon name → child elements, as [tag, attributes]. */
export const ICONS = {
  bulletList: [['line', { x1: '9', y1: '6', x2: '20', y2: '6' }], ['line', { x1: '9', y1: '12', x2: '20', y2: '12' }], ['line', { x1: '9', y1: '18', x2: '20', y2: '18' }], ['circle', { cx: '4.5', cy: '6', r: '1' }], ['circle', { cx: '4.5', cy: '12', r: '1' }], ['circle', { cx: '4.5', cy: '18', r: '1' }]],
  orderedList: [['line', { x1: '10', y1: '6', x2: '20', y2: '6' }], ['line', { x1: '10', y1: '12', x2: '20', y2: '12' }], ['line', { x1: '10', y1: '18', x2: '20', y2: '18' }], ['path', { d: 'M4 4h1v4' }], ['path', { d: 'M4 10.5c.5-.5 2-.7 2 .5 0 1-2 1.5-2 3h2' }], ['path', { d: 'M4 16h2l-1 1.5c1 0 1 2.5-1 2' }]],
  quote: [['path', { d: 'M7 7h4v6H6v-1a5 5 0 0 1 1-3' }], ['path', { d: 'M15 7h4v6h-5v-1a5 5 0 0 1 1-3' }], ['line', { x1: '5', y1: '18', x2: '19', y2: '18' }]],
  divider: [['line', { x1: '3', y1: '12', x2: '21', y2: '12' }], ['path', { d: 'M8 7l4-3 4 3' }], ['path', { d: 'M8 17l4 3 4-3' }]],
  link: [['path', { d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1' }], ['path', { d: 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' }]],
  unlink: [['path', { d: 'M15.5 13.5l3-3a4 4 0 0 0-5.7-5.7l-1 1' }], ['path', { d: 'M8.5 10.5l-3 3a4 4 0 0 0 5.7 5.7l1-1' }], ['line', { x1: '4', y1: '4', x2: '20', y2: '20' }]],
  clear: [['path', { d: 'M6 5h12' }], ['path', { d: 'M12 5l-3 14' }], ['line', { x1: '14', y1: '14', x2: '20', y2: '20' }], ['line', { x1: '20', y1: '14', x2: '14', y2: '20' }]],
  undo: [['path', { d: 'M9 14L4 9l5-5' }], ['path', { d: 'M4 9h11a5 5 0 0 1 0 10h-3' }]],
  redo: [['path', { d: 'M15 14l5-5-5-5' }], ['path', { d: 'M20 9H9a5 5 0 0 0 0 10h3' }]],
  badge: [['rect', { x: '3', y: '7', width: '18', height: '10', rx: '5' }], ['line', { x1: '8', y1: '12', x2: '16', y2: '12' }]],
  steps: [['circle', { cx: '5', cy: '6', r: '2' }], ['circle', { cx: '5', cy: '18', r: '2' }], ['line', { x1: '5', y1: '8', x2: '5', y2: '16' }], ['line', { x1: '10', y1: '6', x2: '20', y2: '6' }], ['line', { x1: '10', y1: '18', x2: '20', y2: '18' }]],
  imageGrid: [['rect', { x: '3', y: '3', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '14', y: '3', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '3', y: '14', width: '7', height: '7', rx: '1.5' }], ['rect', { x: '14', y: '14', width: '7', height: '7', rx: '1.5' }]],
  media: [['rect', { x: '3', y: '4', width: '7', height: '7', rx: '1.5' }], ['path', { d: 'M14 5h7M14 9h7M3 16h18M3 20h12' }]],
  slider: [['rect', { x: '5', y: '5', width: '14', height: '11', rx: '2' }], ['path', { d: 'M2 9l1.5 1.5L2 12' }], ['path', { d: 'M22 9l-1.5 1.5L22 12' }], ['circle', { cx: '9', cy: '20', r: '.5' }], ['circle', { cx: '12', cy: '20', r: '.5' }], ['circle', { cx: '15', cy: '20', r: '.5' }]],
  table: [['rect', { x: '3', y: '4', width: '18', height: '16', rx: '2' }], ['line', { x1: '3', y1: '10', x2: '21', y2: '10' }], ['line', { x1: '3', y1: '15', x2: '21', y2: '15' }], ['line', { x1: '10', y1: '4', x2: '10', y2: '20' }]],
  up: [['path', { d: 'M6 15l6-6 6 6' }]],
  down: [['path', { d: 'M6 9l6 6 6-6' }]],
  x: [['line', { x1: '6', y1: '6', x2: '18', y2: '18' }], ['line', { x1: '18', y1: '6', x2: '6', y2: '18' }]],
};

/** A new <svg> element for the icon `name`. */
export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries(SVG_ATTRS)) svg.setAttribute(key, value);
  for (const [tag, attrs] of ICONS[name] ?? []) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    svg.appendChild(el);
  }
  return svg;
}

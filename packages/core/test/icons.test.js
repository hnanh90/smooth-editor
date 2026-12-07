import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS, SVG_ATTRS, icon } from '../src/ui/icons.js';
import { TOOLBAR } from '../src/ui/toolbar.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Icons the dialogs use: the close button (x) and the image rows (up, down, x). */
const DIALOG_ICONS = ['up', 'down', 'x'];

const used = () => {
  const names = new Set(DIALOG_ICONS);
  for (const group of TOOLBAR) for (const item of group.items) if (item.icon) names.add(item.icon);
  return names;
};

test('every icon the toolbar and the dialogs use exists', () => {
  for (const name of used()) assert.ok(Object.hasOwn(ICONS, name), name);
});

test('every icon is used (no dead icons)', () => {
  const names = used();
  for (const name of Object.keys(ICONS)) assert.ok(names.has(name), name);
});

for (const name of Object.keys(ICONS)) {
  test(`icon ${name} is an SVG with the shared attributes and at least one shape`, () => {
    const svg = icon(name);
    assert.equal(svg.namespaceURI, SVG_NS);
    assert.equal(svg.localName, 'svg');
    const attrs = Object.fromEntries([...svg.attributes].map((a) => [a.name, a.value]));
    assert.deepEqual(attrs, { ...SVG_ATTRS });
    assert.ok(svg.children.length > 0);
    for (const child of svg.children) assert.equal(child.namespaceURI, SVG_NS);
  });
}

test('icon() builds a fresh element each time', () => {
  assert.notEqual(icon('x'), icon('x'));
});

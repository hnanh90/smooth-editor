import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromAttrs, toAttrs } from '../src/ui/dialogs/state.js';
import { BLOCKS } from '../src/blocks/index.js';

const EMPTY_ROW = { src: '', alt: '', caption: '' };

test('fromAttrs: defaults and fallbacks', () => {
  assert.deepEqual(fromAttrs('link', {}), { href: '', text: '' });
  assert.deepEqual(fromAttrs('link', { href: 42 }), { href: '', text: '' });
  assert.deepEqual(fromAttrs('badge', { text: 'A', variant: 'bogus' }), { text: 'A', variant: 'success' });
  assert.deepEqual(fromAttrs('badge', { variant: 'danger' }), { text: '', variant: 'danger' });
  assert.deepEqual(fromAttrs('media', { side: 'top', size: 'xl' }), { src: '', alt: '', side: 'left', size: 'md' });
  assert.deepEqual(fromAttrs('media', { src: '/a.png', alt: 'A', side: 'right', size: 'lg' }), {
    src: '/a.png',
    alt: 'A',
    side: 'right',
    size: 'lg',
  });
  assert.deepEqual(fromAttrs('imageGrid', { columns: '9', width: 33, align: 'top' }), {
    items: [EMPTY_ROW],
    columns: 4,
    width: 100,
    align: 'left',
  });
  assert.deepEqual(fromAttrs('imageGrid', { columns: 1, width: '50', align: 'center', items: [{ src: '/a.png' }] }), {
    items: [{ src: '/a.png', alt: '', caption: '' }],
    columns: 1,
    width: 50,
    align: 'center',
  });
  assert.deepEqual(fromAttrs('slider', { ratio: '2/1', autoplay: 75000 }), {
    items: [EMPTY_ROW],
    ratio: '16/9',
    seconds: 60,
    autoplayMs: 75000,
  });
  assert.deepEqual(fromAttrs('slider', { ratio: '4/3', autoplay: 2500 }).seconds, 2);
  assert.deepEqual(fromAttrs('slider', null), { items: [EMPTY_ROW], ratio: '16/9', seconds: 0, autoplayMs: 0 });
  assert.deepEqual(fromAttrs('table', {}), { layout: false, columns: 3, rows: 3, header: true });
  assert.deepEqual(fromAttrs('table', { layout: 'yes', columns: 9, rows: '0', header: 'no' }), { layout: false, columns: 6, rows: 1, header: true });
  assert.deepEqual(fromAttrs('table', { layout: true, header: false }), { layout: true, columns: 3, rows: 3, header: false });
});

test('fromAttrs: items keep strings only; missing items give one empty row', () => {
  const state = fromAttrs('slider', { items: [{ src: '/a.png', alt: 3, caption: 'C' }, null, 'x', [1]] });
  assert.deepEqual(state.items, [{ src: '/a.png', alt: '', caption: 'C' }]);
  assert.deepEqual(fromAttrs('imageGrid', { items: [] }).items, [EMPTY_ROW]);
  assert.deepEqual(fromAttrs('imageGrid', { items: 'nope' }).items, [EMPTY_ROW]);
});

test('toAttrs trims every value and drops blank rows', () => {
  assert.deepEqual(toAttrs('link', { href: ' /a ', text: ' T ' }), { href: '/a', text: 'T' });
  assert.deepEqual(toAttrs('badge', { text: ' Done ', variant: 'info' }), { text: 'Done', variant: 'info' });
  assert.deepEqual(toAttrs('media', { src: ' /a.png ', alt: ' A ', side: 'right', size: 'sm' }), {
    src: '/a.png',
    alt: 'A',
    side: 'right',
    size: 'sm',
  });
  const items = [EMPTY_ROW, { src: ' /a.png ', alt: ' A ', caption: ' C ' }, { src: '   ', alt: 'x', caption: '' }];
  assert.deepEqual(toAttrs('imageGrid', { items, columns: 3, width: 50, align: 'right' }), {
    items: [{ src: '/a.png', alt: 'A', caption: 'C' }],
    columns: 3,
    width: 50,
    align: 'right',
  });
});

test('slider autoplay: an untouched field keeps the stored ms; an edited one is seconds × 1000', () => {
  const state = fromAttrs('slider', { autoplay: 2500, items: [{ src: '/a.png', alt: 'A' }] });
  assert.equal(toAttrs('slider', state).autoplay, 2500);
  assert.equal(toAttrs('slider', { ...state, seconds: 3 }).autoplay, 3000);
  assert.equal(toAttrs('slider', { ...state, seconds: '3' }).autoplay, 3000);
  assert.equal(toAttrs('slider', { ...state, seconds: 'abc' }).autoplay, 0);
  assert.equal(toAttrs('slider', { ...state, seconds: 99 }).autoplay, 60000);
  assert.equal(toAttrs('slider', { ...state, seconds: -4 }).autoplay, 0);
  assert.equal(toAttrs('slider', fromAttrs('slider', { autoplay: 5000 })).autoplay, 5000);
  assert.equal(toAttrs('slider', fromAttrs('slider', {})).autoplay, 0);
});

test("toAttrs output is stable under the block's dialog.clean", () => {
  const cases = {
    badge: { text: ' Done ', variant: 'warning' },
    media: { src: '/a.png', alt: 'A', side: 'right', size: 'lg' },
    imageGrid: { items: [{ src: '/a.png', alt: 'A', caption: 'C' }, EMPTY_ROW], columns: 1, width: 75, align: 'center' },
    slider: { items: [{ src: 'https://cdn.example.com/b.png', alt: 'B', caption: '' }], ratio: '1/1', seconds: 7, autoplayMs: 0 },
    table: { layout: true, columns: '4', rows: 25, header: false },
  };
  for (const [type, state] of Object.entries(cases)) {
    const attrs = toAttrs(type, state);
    const clean = BLOCKS[type].dialog.clean;
    if (clean) assert.deepEqual(clean(attrs), attrs, type);
  }
});

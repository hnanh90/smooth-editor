import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locales } from '../src/index.js';
import { formatLabel } from '../src/labels.js';
import { GRID_WIDTHS, SLIDER_RATIOS } from '../src/enums.js';
import { FIXTURES } from './fixtures.js';
import { backdrop, button, choose, errors, footer, positions, type, withEditor } from './dialog-helpers.js';

const en = locales.en;
const vi = locales.vi;

const rows = () => [...backdrop().querySelectorAll('.se-items > .se-item')];
const rowParts = (row) => {
  const [src, alt, caption] = row.querySelectorAll('.se-item__fields input');
  const [up, down, remove] = row.querySelectorAll('.se-item__actions button');
  return { thumb: row.querySelector('.se-item__thumb'), src, alt, caption, up, down, remove };
};
const values = () => rows().map((r) => {
  const p = rowParts(r);
  return [p.src.value, p.alt.value, p.caption.value];
});
const selects = () => [...backdrop().querySelectorAll('.se-row select')];
const rowLabels = () => [...backdrop().querySelectorAll('.se-row > .se-field > span')].map((s) => s.textContent);
const options = (select) => [...select.options].map((o) => [o.value, o.textContent]);

// --- Image grid -------------------------------------------------------------------------------------------

test('grid insert: one empty row, columns 3 focused, no width or alignment; structure and labels', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ toolbarButton }) => {
    toolbarButton('imageGrid').click();
    assert.equal(backdrop().querySelector('.se-dialog__title').textContent, en.imageGrid);
    assert.deepEqual(rowLabels(), [en.columns]);
    const [columns] = selects();
    assert.equal(document.activeElement, columns);
    assert.deepEqual(options(columns), [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]);
    assert.equal(columns.value, '3');
    assert.deepEqual(values(), [['', '', '']]);
    const field = backdrop().querySelector('.se-items').parentNode;
    assert.equal(field.className, 'se-field');
    assert.equal(field.querySelector(':scope > span').textContent, en.images);
    assert.deepEqual([...field.querySelector('.se-upload').children].map((b) => b.textContent), [en.addImage]);
    const p = rowParts(rows()[0]);
    assert.equal(p.thumb.localName, 'div');
    assert.deepEqual(
      [p.src, p.alt, p.caption].map((i) => [i.type, i.getAttribute('placeholder'), i.getAttribute('aria-label')]),
      [['url', en.imageUrl, en.imageUrl], ['text', en.altText, en.altText], ['text', en.caption, en.caption]],
    );
    assert.deepEqual(
      [p.up, p.down, p.remove].map((b) => [b.className, b.getAttribute('title'), b.getAttribute('aria-label'), b.disabled, !!b.querySelector('svg')]),
      [
        ['se-btn se-btn--icon', en.moveUp, en.moveUp, true, true],
        ['se-btn se-btn--icon', en.moveDown, en.moveDown, true, true],
        ['se-btn se-btn--icon se-btn--danger', en.remove, en.remove, false, true],
      ],
    );
    assert.deepEqual(footer().map((r) => r[2]), ['', en.cancel, en.insert]);
  });
});

test('grid insert in a table cell: 1 column (width and alignment shown); Insert leaves the cursor under it', async () => {
  await withEditor({ html: FIXTURES.table }, ({ editor, tt, toolbarButton }) => {
    const cell = positions(tt, 'tableCell')[0];
    tt.commands.setTextSelection(cell + 6); // after "Cell"
    toolbarButton('imageGrid').click();
    assert.deepEqual(rowLabels(), [en.columns, en.imageWidth, en.imageAlign]);
    assert.equal(selects()[0].value, '1');
    type(rowParts(rows()[0]).src, '/img/z.png');
    type(rowParts(rows()[0]).alt, 'Z');
    button(en.insert).click();
    assert.equal(backdrop(), null);
    const grid = '<div class="se-image-grid se-image-grid--cols-1" data-columns="1"><figure class="se-figure"><img src="/img/z.png" alt="Z" loading="lazy"></figure></div>';
    assert.equal(editor.getHtml(), FIXTURES.table.replace('<td><p>Cell</p></td>', `<td><p>Cell</p>${grid}<p></p></td>`));
    assert.equal(tt.state.selection.$from.node(-1).type.name, 'tableCell');
  });
});

test('grid: width and alignment show only for one column, and keep their values while hidden', async () => {
  await withEditor({ html: FIXTURES.imageGridSingleCenter }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('imageGrid').click();
    assert.deepEqual(rowLabels(), [en.columns, en.imageWidth, en.imageAlign]);
    let [columns, width, align] = selects();
    assert.equal(columns.value, '1');
    assert.deepEqual(options(width), GRID_WIDTHS.map((w) => [String(w), `${w}%`]));
    assert.deepEqual(options(align), [['left', en.alignLeft], ['center', en.alignCenter], ['right', en.alignRight]]);
    assert.equal(width.value, '50');
    assert.equal(align.value, 'center');
    choose(width, 75);
    choose(columns, 4);
    assert.deepEqual(rowLabels(), [en.columns]);
    assert.equal(width.isConnected, false);
    choose(columns, 1);
    [columns, width, align] = selects();
    assert.deepEqual([width.value, align.value], ['75', 'center']);
    choose(align, 'right');
    choose(columns, 2);
    choose(columns, 1);
    button(en.save).click();
    assert.equal(
      editor.getHtml(),
      FIXTURES.imageGridSingleCenter.replace('se-image-grid--w-50 se-image-grid--align-center', 'se-image-grid--w-75 se-image-grid--align-right'),
    );
  });
});

test('grid: 4 columns; a stored width that is hidden does not reach the HTML', async () => {
  await withEditor({ html: FIXTURES.imageGridSingleRight }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('imageGrid').click();
    choose(selects()[0], 4);
    button(en.save).click();
    assert.match(editor.getHtml(), /^<div class="se-image-grid se-image-grid--cols-4" data-columns="4">/);
  });
});

// --- Slider ---------------------------------------------------------------------------------------------

test('slider: ratio labels and autoplay; insert', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('slider').click();
    assert.equal(backdrop().querySelector('.se-dialog__title').textContent, en.slider);
    assert.deepEqual(rowLabels(), [en.ratio, en.autoplay]);
    const [ratio] = selects();
    assert.equal(document.activeElement, ratio);
    assert.deepEqual(options(ratio), SLIDER_RATIOS.map((r) => [r, r.replace('/', ' : ')]));
    assert.equal(options(ratio)[0][1], '16 : 9');
    const autoplay = backdrop().querySelector('input[type=number]');
    assert.deepEqual(['min', 'max', 'step'].map((a) => autoplay.getAttribute(a)), ['0', '60', '1']);
    assert.equal(autoplay.value, '0');
    choose(ratio, '4/3');
    type(autoplay, '3');
    const p = rowParts(rows()[0]);
    type(p.src, '/img/1.png');
    type(p.alt, 'One');
    button(en.insert).click();
    assert.match(editor.getHtml(), /<div class="se-slider" data-ratio="4\/3" data-autoplay="3000">/);
  });
});

test('slider edit: an untouched autoplay keeps a value that is not whole seconds', async () => {
  const html = FIXTURES.slider.replace('data-autoplay="5000"', 'data-autoplay="2500"');
  await withEditor({ html }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('slider').click();
    assert.equal(backdrop().querySelector('input[type=number]').value, '2');
    assert.deepEqual(values(), [['/img/1.png', 'One', 'First'], ['/img/2.png', 'Two', '']]);
    button(en.save).click();
    assert.equal(editor.getHtml(), html);
  });
});

// --- Rows -----------------------------------------------------------------------------------------------

test('rows: Add appends an empty row and focuses its URL field; thumbnails follow the URL', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ toolbarButton }) => {
    toolbarButton('imageGrid').click();
    button(en.addImage).click();
    assert.equal(rows().length, 2);
    const second = rowParts(rows()[1]);
    assert.equal(document.activeElement, second.src);
    type(second.src, 'https://cdn.example.com/b.png');
    let thumb = rowParts(rows()[1]).thumb;
    assert.equal(thumb.localName, 'img');
    assert.equal(thumb.getAttribute('src'), 'https://cdn.example.com/b.png');
    type(second.src, 'data:image/png;base64,AAAA');
    thumb = rowParts(rows()[1]).thumb;
    assert.equal(thumb.localName, 'div');
    assert.deepEqual(rows().map((r) => [rowParts(r).up.disabled, rowParts(r).down.disabled]), [[true, false], [false, true]]);
  });
});

test('rows: move keeps the values and the focus on the pressed button; disabled at the ends', async () => {
  await withEditor({ html: FIXTURES.imageGrid }, ({ tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('imageGrid').click();
    button(en.addImage).click();
    type(rowParts(rows()[2]).src, '/img/c.png');
    assert.deepEqual(values().map((v) => v[0]), ['/img/a.png', 'https://cdn.example.com/b.png', '/img/c.png']);
    const [, middle] = rows();
    const down = rowParts(middle).down;
    down.focus();
    down.click();
    assert.deepEqual(values().map((v) => v[0]), ['/img/a.png', '/img/c.png', 'https://cdn.example.com/b.png']);
    assert.equal(rows()[2], middle, 'the same row element moved');
    assert.equal(down.disabled, true);
    assert.equal(document.activeElement, rowParts(middle).up, 'at the end, focus goes to the other direction');

    const up = rowParts(middle).up;
    up.click();
    assert.equal(document.activeElement, up);
    assert.deepEqual(values().map((v) => v[0]), ['/img/a.png', 'https://cdn.example.com/b.png', '/img/c.png']);
    assert.deepEqual(
      rows().map((r) => [rowParts(r).up.disabled, rowParts(r).down.disabled]),
      [[true, false], [false, false], [false, true]],
    );
    assert.deepEqual(values()[1], ['https://cdn.example.com/b.png', 'B', '']);
  });
});

test('rows: remove (down to zero rows); focus stays in the dialog; Save reads the remaining rows', async () => {
  await withEditor({ html: FIXTURES.imageGrid }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('imageGrid').click();
    const first = rowParts(rows()[0]).remove;
    first.focus();
    first.click();
    assert.deepEqual(values(), [['https://cdn.example.com/b.png', 'B', '']]);
    assert.equal(document.activeElement, rowParts(rows()[0]).remove);
    rowParts(rows()[0]).remove.click();
    assert.equal(rows().length, 0);
    assert.equal(document.activeElement, button(en.addImage));
    button(en.save).click();
    assert.deepEqual(errors(), [en.errorNoImages]);
    button(en.addImage).click();
    type(rowParts(rows()[0]).src, '/img/z.png');
    type(rowParts(rows()[0]).alt, 'Z');
    button(en.save).click();
    assert.equal(backdrop(), null);
    assert.equal(
      editor.getHtml(),
      '<div class="se-image-grid se-image-grid--cols-2" data-columns="2"><figure class="se-figure"><img src="/img/z.png" alt="Z" loading="lazy"></figure></div>',
    );
  });
});

test('errors are numbered by row, blank rows included; requireAltText: false allows a missing alt', async () => {
  for (const kind of ['imageGrid', 'slider']) {
    await withEditor({ html: '<p>x</p>' }, async ({ editor, tt, toolbarButton }) => {
      toolbarButton(kind).click();
      button(en.addImage).click();
      button(en.addImage).click();
      const [, second, third] = rows().map(rowParts);
      type(second.src, 'javascript:x');
      type(third.src, '/ok.png');
      button(en.insert).click();
      assert.deepEqual(errors(), [formatLabel(en.errorImageUrl, 2), formatLabel(en.errorAltText, 3)]);
      editor.setOptions({ labels: 'vi' });
      assert.deepEqual(errors(), [formatLabel(vi.errorImageUrl, 2), formatLabel(vi.errorAltText, 3)]);
      type(second.src, '');
      editor.setOptions({ requireAltText: false });
      button(vi.insert).click();
      assert.equal(backdrop(), null, kind);
      assert.equal(positions(tt, kind).length, 1);
    });
  }
});

test('relabel keeps every value and the focus', async () => {
  await withEditor({ html: FIXTURES.slider }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('slider').click();
    const before = values();
    const caption = rowParts(rows()[1]).caption;
    type(caption, 'typed');
    caption.focus();
    editor.setOptions({ labels: 'vi' });
    assert.equal(document.activeElement, caption);
    assert.deepEqual(values(), [before[0], ['/img/2.png', 'Two', 'typed']]);
    assert.deepEqual(rowLabels(), [vi.ratio, vi.autoplay]);
    const p = rowParts(rows()[0]);
    assert.equal(p.src.getAttribute('placeholder'), vi.imageUrl);
    assert.equal(p.up.getAttribute('title'), vi.moveUp);
    assert.ok(button(vi.addImage));
    assert.equal(backdrop().querySelector('.se-items').parentNode.querySelector(':scope > span').textContent, vi.images);
  });
});

test('a removed row drops its label bindings', async () => {
  await withEditor({ html: FIXTURES.imageGrid }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('imageGrid').click();
    const removed = rows()[0];
    rowParts(removed).remove.click();
    editor.setOptions({ labels: 'vi' });
    assert.equal(rowParts(removed).src.getAttribute('placeholder'), en.imageUrl);
    assert.equal(rowParts(rows()[0]).src.getAttribute('placeholder'), vi.imageUrl);
  });
});

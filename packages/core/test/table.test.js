// The table block: the layout attribute (class se-table--layout), the header-row toggle and the inline layout rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from '../src/index.js';
import { FIXTURES } from './fixtures.js';
import { fragment, readBack } from './helpers.js';
import { positions } from './dialog-helpers.js';

/** Creates an editor without a toolbar; `fn(editor, tt, root)`; then destroys it. */
function withTable(html, fn, options = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  const editor = createEditor(root, { toolbar: false, ...options, html });
  try {
    fn(editor, root.querySelector('.ProseMirror').editor, root);
  } finally {
    editor.destroy();
    root.remove();
  }
}

const colgroup = (n) => `<colgroup>${'<col style="min-width: 25px;">'.repeat(n)}</colgroup>`;
const table = (cls, n, body) => `<table class="${cls}" style="min-width: ${25 * n}px;">${colgroup(n)}<tbody>${body}</tbody></table>`;
const row = (tag, texts, attrs = []) => `<tr>${texts.map((t, i) => `<${tag}${attrs[i] ?? ''}><p>${t}</p></${tag}>`).join('')}</tr>`;

/** The cell tags of each row. */
const tags = (html) => [...fragment(html).querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.localName).join(','));

// --- Layout attribute -----------------------------------------------------------------------------------

test('se-table--layout loads as layout: true and is written after se-table; other classes are dropped', () => {
  withTable(FIXTURES.tableLayoutHeader, (editor, tt) => {
    assert.equal(tt.state.doc.firstChild.attrs.layout, true);
    assert.equal(editor.getHtml(), FIXTURES.tableLayoutHeader);
  });
  withTable(FIXTURES.table, (editor, tt) => assert.equal(tt.state.doc.firstChild.attrs.layout, false));
  const messy = FIXTURES.tableLayoutHeader.replace('class="se-table se-table--layout"', 'class="foo se-table--layout se-table bar"');
  assert.equal(readBack(messy), FIXTURES.tableLayoutHeader);
  assert.equal(readBack(FIXTURES.tableLayoutHeader.replace('class="se-table se-table--layout"', 'class="se-table--layout"')), FIXTURES.tableLayoutHeader);
  assert.equal(readBack(FIXTURES.table.replace('class="se-table"', 'class="se-table se-table--other"')), FIXTURES.table);
});

test('the editor DOM table carries the class, and a layout change re-renders it', () => {
  withTable(FIXTURES.table, (editor, tt, root) => {
    const cls = () => root.querySelector('.ProseMirror table').getAttribute('class');
    assert.equal(cls(), 'se-table');
    tt.commands.command(({ tr }) => {
      tr.setNodeMarkup(0, undefined, { ...tt.state.doc.firstChild.attrs, layout: true });
      return true;
    });
    assert.equal(cls(), 'se-table se-table--layout');
    assert.equal(editor.getHtml(), FIXTURES.table.replace('class="se-table"', 'class="se-table se-table--layout"'));
    tt.commands.undo();
    assert.equal(cls(), 'se-table');
  });
});

// --- Header row -----------------------------------------------------------------------------------------

test('headerRow on a one-row header table turns every cell into td (the first one too), then back into th', () => {
  const html = table('se-table', 3, row('th', ['a', 'b', 'c']));
  for (let cell = 0; cell < 3; cell++) {
    withTable(html, (editor, tt) => {
      tt.commands.setTextSelection(positions(tt, 'paragraph')[cell] + 1);
      assert.equal(editor.run('headerRow'), true);
      assert.deepEqual(tags(editor.getHtml()), ['td,td,td'], `cursor in cell ${cell + 1}`);
      assert.equal(editor.run('headerRow'), true);
      assert.equal(editor.getHtml(), html);
    });
  }
});

test('headerRow on a three-row table changes the first row only; spans and other attrs stay; one undo step', () => {
  const html = table('se-table', 2, row('th', ['Wide'], [' colspan="2"']) + row('td', ['a', 'b']) + row('td', ['c', 'd']));
  withTable(html, (editor, tt) => {
    const last = positions(tt, 'paragraph').at(-1);
    tt.commands.setTextSelection(last + 1); // the cursor in a body row
    assert.equal(editor.run('headerRow'), true);
    const off = editor.getHtml();
    assert.equal(off, html.replace('<th colspan="2"><p>Wide</p></th>', '<td colspan="2"><p>Wide</p></td>'));
    assert.equal(editor.run('undo'), true);
    assert.equal(editor.getHtml(), html, 'one undo step brings the header row back');
    assert.equal(editor.run('redo'), true);
    assert.equal(editor.getHtml(), off);
    assert.equal(editor.run('headerRow'), true);
    assert.equal(editor.getHtml(), html);
  });
});

test('headerRow: a mixed first row becomes all th; the innermost table is the one that changes', () => {
  const mixed = table('se-table', 2, row('th', ['h']).replace('</tr>', '<td><p>x</p></td></tr>') + row('td', ['a', 'b']));
  withTable(mixed, (editor, tt) => {
    tt.commands.setTextSelection(positions(tt, 'paragraph')[0] + 1);
    editor.run('headerRow');
    assert.deepEqual(tags(editor.getHtml()), ['th,th', 'td,td']);
  });
  withTable(FIXTURES.tableLayoutNested, (editor, tt) => {
    tt.commands.setTextSelection(positions(tt, 'paragraph')[0] + 1); // "Head", in the inner table
    editor.run('headerRow');
    assert.equal(editor.getHtml(), FIXTURES.tableLayoutNested.replace('<th><p>Head</p></th><th><p>Head 2</p></th>', '<td><p>Head</p></td><td><p>Head 2</p></td>'));
  });
});

test('headerRow outside a table does nothing', () => {
  withTable('<p>x</p>', (editor) => {
    assert.equal(editor.run('headerRow'), false);
    assert.equal(editor.getHtml(), '<p>x</p>');
  });
});

// --- Inline mode ----------------------------------------------------------------------------------------

test('inline: the layout rules reach the outer table only; a nested data table keeps its look', () => {
  const out = fragment(readBack(FIXTURES.tableLayoutNested, { outputMode: 'inline' }));
  const [outer, inner] = out.querySelectorAll('table');
  const style = (el) => el.getAttribute('style');
  assert.match(style(outer), /display: block; font-size: 1em; line-height: inherit;/);
  assert.match(style(outer.querySelector(':scope > colgroup')), /^display: none;$/);
  assert.match(style(outer.querySelector(':scope > tbody')), /^display: block;$/);
  assert.match(style(outer.querySelector(':scope > tbody > tr')), /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 180px\), 1fr\)\); gap: 1\.5em;/);
  const outerCell = outer.querySelector(':scope > tbody > tr > td');
  assert.match(style(outerCell), /display: flex; flex-direction: column; gap: 0\.6em; min-width: 0; padding: 0; border: 0; font-weight: inherit;$/);
  assert.match(style(inner), /margin: 0;/, 'a direct child of a layout cell loses its margin');
  assert.doesNotMatch(style(inner), /display: block/);
  assert.equal(inner.querySelector(':scope > colgroup').getAttribute('style'), null);
  assert.equal(inner.querySelector(':scope > tbody').getAttribute('style'), null);
  assert.equal(inner.querySelector('tr').getAttribute('style'), null);
  for (const cell of inner.querySelectorAll('th, td')) {
    assert.match(style(cell), /border-bottom: 1px solid/);
    assert.doesNotMatch(style(cell), /display: flex|border: 0/);
  }
  assert.match(style(inner.querySelector('th')), /font-weight: 600/);
});

test('inline: a second row of a layout table gets the row gap; a data table gets none of the layout rules', () => {
  const out = fragment(readBack(FIXTURES.tableLayoutHeader, { outputMode: 'inline' }));
  const [first, second] = out.querySelectorAll('tr');
  assert.doesNotMatch(first.getAttribute('style'), /margin-top/);
  assert.match(second.getAttribute('style'), /margin-top: 1\.5em;/);
  assert.match(out.querySelector('th').getAttribute('style'), /font-weight: 600;.*font-weight: inherit;/);
  const data = readBack(FIXTURES.table, { outputMode: 'inline' });
  assert.doesNotMatch(data, /display: grid|display: flex|display: none/);
});

// --- Dialog: insert, clamps, edit -----------------------------------------------------------------------

/** onOpenDialog that records every call and handles the dialog. */
function recorder() {
  const calls = [];
  return { calls, handler: (type, attrs, ctx) => calls.push({ type, attrs, ctx }) > 0 };
}

const emptyRow = (tag, n) => `<tr>${`<${tag}><p></p></${tag}>`.repeat(n)}</tr>`;

test('insert through the dialog: a 1×3 column layout without a header row, the cursor in the first cell', () => {
  const rec = recorder();
  withTable('', (editor, tt) => {
    assert.equal(editor.openDialog('table'), true);
    const { type, attrs, ctx } = rec.calls[0];
    assert.equal(type, 'table');
    assert.equal(ctx.isEdit, false);
    assert.deepEqual(attrs, { layout: false, columns: 3, rows: 3, header: true });
    assert.equal(ctx.apply({ layout: true, columns: 3, rows: 1, header: false }), true);
    assert.equal(editor.getHtml(), table('se-table se-table--layout', 3, emptyRow('td', 3)));
    const { $from } = tt.state.selection;
    assert.equal($from.node(-1).type.name, 'tableCell');
    assert.equal($from.index(-2), 0, 'the first cell');
    assert.equal(editor.run('undo'), true);
    assert.equal(editor.getHtml(), '');
  }, { onOpenDialog: rec.handler });
});

test('insert: values are clamped (columns 1–6, rows 1–20); garbage gives the defaults', () => {
  const cases = [
    [{ columns: 99, rows: 0 }, table('se-table', 6, emptyRow('th', 6))],
    [{ columns: 0, rows: 99, header: false, layout: 'yes' }, table('se-table', 1, emptyRow('td', 1).repeat(20))],
    [{ columns: 'x', rows: null, header: 'no' }, table('se-table', 3, emptyRow('th', 3) + emptyRow('td', 3).repeat(2))],
  ];
  for (const [attrs, expected] of cases) {
    const rec = recorder();
    withTable('', (editor) => {
      editor.openDialog('table');
      assert.equal(rec.calls[0].ctx.apply(attrs), true);
      assert.equal(editor.getHtml(), expected, JSON.stringify(attrs));
    }, { onOpenDialog: rec.handler });
  }
});

test('insert while a block is selected puts the table after it', () => {
  const rec = recorder();
  const grid = FIXTURES.imageGridSingleCenter;
  withTable(`${grid}<p>x</p>`, (editor, tt) => {
    tt.commands.setNodeSelection(0);
    editor.openDialog('table');
    rec.calls[0].ctx.apply({ layout: false, columns: 2, rows: 2, header: true });
    assert.equal(editor.getHtml(), `${grid}${table('se-table', 2, emptyRow('th', 2) + emptyRow('td', 2))}<p>x</p>`);
    assert.equal(tt.state.selection.$from.node(-1).type.name, 'tableHeader');
  }, { onOpenDialog: rec.handler });
});

test('insert while a badge is node-selected keeps the badge: the table goes after it, splitting the paragraph', () => {
  const rec = recorder();
  const badge = '<span class="se-badge se-badge--success" data-variant="success">b</span>';
  withTable(`<p>a${badge}c</p>`, (editor, tt) => {
    editor.openDialog('table');
    tt.commands.setNodeSelection(2);
    assert.equal(rec.calls[0].ctx.apply({ layout: true, columns: 2, rows: 1, header: false }), true);
    assert.equal(editor.getHtml(), `<p>a${badge}</p>${table('se-table se-table--layout', 2, emptyRow('td', 2))}<p>c</p>`);
    assert.equal(tt.state.selection.$from.node(-1).type.name, 'tableCell');
    assert.equal(editor.run('undo'), true);
    assert.equal(editor.getHtml(), `<p>a${badge}c</p>`, 'one undo step');
  }, { onOpenDialog: rec.handler });
});

test('the Table dialog inside a table edits it: { layout, header } of the innermost table', () => {
  const rec = recorder();
  withTable(FIXTURES.tableLayoutNested, (editor, tt) => {
    const [outer, inner] = positions(tt, 'table');
    tt.commands.setTextSelection(positions(tt, 'paragraph')[0] + 1); // "Head", in the inner table
    assert.equal(editor.openDialog('table'), true);
    let { attrs, ctx } = rec.calls.at(-1);
    assert.equal(ctx.isEdit, true);
    assert.equal(ctx.pos, inner);
    assert.deepEqual(attrs, { layout: false, header: true });

    tt.commands.setTextSelection(positions(tt, 'paragraph')[4] + 1); // "Beside", in the outer table
    editor.openDialog('table');
    ({ attrs, ctx } = rec.calls.at(-1));
    assert.equal(ctx.pos, outer);
    assert.deepEqual(attrs, { layout: true, header: false });
    assert.equal(ctx.remove(), true, 'a host may still remove it');
    assert.equal(editor.getHtml(), '');
  }, { onOpenDialog: rec.handler });
});

test('edit: layout and header change in one step; header left out keeps a mixed first row', () => {
  const rec = recorder();
  const mixed = table('se-table', 2, '<tr><th><p>h</p></th><td><p>x</p></td></tr>' + row('td', ['a', 'b']));
  withTable(mixed, (editor, tt) => {
    tt.commands.setTextSelection(positions(tt, 'paragraph')[0] + 1);
    editor.openDialog('table');
    assert.deepEqual(rec.calls.at(-1).attrs, { layout: false, header: false });
    assert.equal(rec.calls.at(-1).ctx.apply({ layout: true, header: true }), true);
    assert.deepEqual(tags(editor.getHtml()), ['th,th', 'td,td']);
    assert.match(editor.getHtml(), /^<table class="se-table se-table--layout"/);
    assert.equal(editor.run('undo'), true);
    assert.equal(editor.getHtml(), mixed, 'one undo step');

    editor.openDialog('table');
    assert.equal(rec.calls.at(-1).ctx.apply({ layout: true }), true);
    assert.equal(editor.getHtml(), mixed.replace('class="se-table"', 'class="se-table se-table--layout"'));
  }, { onOpenDialog: rec.handler });
});

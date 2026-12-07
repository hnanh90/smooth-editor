// The built-in Table dialog: insert (style, columns, rows, header row) and edit (style and header row).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locales } from '../src/index.js';
import { FIXTURES } from './fixtures.js';
import { backdrop, button, choose, footer, key, positions, type, withEditor } from './dialog-helpers.js';
import { fragment } from './helpers.js';

const en = locales.en;
const vi = locales.vi;

const parts = () => {
  const b = backdrop();
  return {
    group: b.querySelector('.se-variants'),
    radios: [...b.querySelectorAll('.se-variants input[type=radio]')],
    columns: b.querySelector('.se-row select'),
    rows: b.querySelector('.se-row input[type=number]'),
    header: b.querySelector('label.se-check > input[type=checkbox]'),
  };
};
const checkedStyle = () => parts().radios.find((r) => r.checked).value;
const radio = (value) => parts().radios.find((r) => r.value === value);

/** The cell tags of each row of every table, outer first. */
const tags = (html) => [...fragment(html).querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.localName).join(','));

/** Puts the cursor in the first paragraph inside the table at index `n`. */
function cursorInTable(tt, n = 0) {
  const at = positions(tt, 'table')[n];
  const p = positions(tt, 'paragraph').find((pos) => pos > at);
  tt.commands.setTextSelection(p + 1);
}

test('insert: structure and labels; the checked style is focused; defaults 3 × 3 with a header row', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ toolbarButton }) => {
    toolbarButton('table').click();
    const b = backdrop();
    assert.equal(b.querySelector('.se-dialog__title').textContent, en.table);
    const { group, radios, columns, rows, header } = parts();
    assert.equal(group.className, 'se-variants');
    assert.equal(group.getAttribute('role'), 'radiogroup');
    assert.equal(group.getAttribute('aria-label'), en.tableStyle);
    assert.equal(group.closest('div.se-field').querySelector(':scope > span').textContent, en.tableStyle);
    assert.deepEqual(radios.map((r) => [r.value, r.nextElementSibling.textContent]), [['data', en.tableStyleData], ['layout', en.tableStyleLayout]]);
    assert.ok(radios.every((r) => r.name === radios[0].name && r.name.endsWith('-style')));
    assert.equal(checkedStyle(), 'data');
    assert.equal(document.activeElement, radios[0]);
    assert.deepEqual([...b.querySelectorAll('.se-row > .se-field > span')].map((s) => s.textContent), [en.columns, en.rows]);
    assert.deepEqual([...columns.options].map((o) => [o.value, o.textContent]), ['1', '2', '3', '4', '5', '6'].map((n) => [n, n]));
    assert.equal(columns.value, '3');
    assert.deepEqual(['type', 'min', 'max', 'step'].map((a) => rows.getAttribute(a)), ['number', '1', '20', '1']);
    assert.equal(rows.value, '3');
    assert.equal(header.checked, true);
    assert.equal(header.parentNode.querySelector('span').textContent, en.headerRow);
    assert.deepEqual(footer(), [
      ['span', 'se-spacer', ''],
      ['button', 'se-btn', en.cancel],
      ['button', 'se-btn se-btn--primary', en.insert],
    ]);
  });
});

test('insert with the defaults gives a 3 × 3 table with a header row', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, tt, toolbarButton }) => {
    tt.commands.setTextSelection(2);
    toolbarButton('table').click();
    button(en.insert).click();
    assert.equal(backdrop(), null);
    const html = editor.getHtml();
    assert.match(html, /^<p>x<\/p><table class="se-table" style="min-width: 75px;">/);
    assert.deepEqual(tags(html), ['th,th,th', 'td,td,td', 'td,td,td']);
    assert.equal(tt.state.selection.$from.node(-1).type.name, 'tableHeader');
  });
});

test('Columns sets rows to 1 and unticks the header row; Table gives the defaults back', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('table').click();
    radio('layout').click();
    assert.equal(parts().rows.value, '1');
    assert.equal(parts().header.checked, false);
    radio('data').click();
    assert.equal(parts().rows.value, '3');
    assert.equal(parts().header.checked, true);
    radio('layout').click();
    choose(parts().columns, 2);
    button(en.insert).click();
    const html = editor.getHtml();
    assert.match(html, /<table class="se-table se-table--layout" style="min-width: 50px;">/);
    assert.deepEqual(tags(html), ['td,td']);
  });
});

test('insert: Columns, Table, Columns again applies the Columns preset each time', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ toolbarButton }) => {
    toolbarButton('table').click();
    for (const [style, rows, header] of [['layout', '1', false], ['data', '3', true], ['layout', '1', false]]) {
      radio(style).click();
      assert.deepEqual([parts().rows.value, parts().header.checked], [rows, header], style);
    }
  });
});

test('edit: leaving the opening style and coming back restores the opening header row', async () => {
  await withEditor({ html: FIXTURES.tableLayoutHeader }, ({ editor, tt, toolbarButton }) => {
    cursorInTable(tt);
    toolbarButton('table').click();
    assert.equal(checkedStyle(), 'layout');
    assert.equal(parts().header.checked, true);
    radio('data').click();
    assert.equal(parts().header.checked, true);
    radio('layout').click();
    assert.equal(parts().header.checked, true, 'the opening style: the opening value, not the Columns preset');
    button(en.save).click();
    assert.equal(editor.getHtml(), FIXTURES.tableLayoutHeader, 'row 0 keeps its th cells');
  });
});

test('fields the user changed are kept when the style changes', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('table').click();
    type(parts().rows, '2');
    radio('layout').click();
    assert.equal(parts().rows.value, '2');
    assert.equal(parts().header.checked, false, 'the header row is still untouched');
    parts().header.click();
    radio('data').click();
    radio('layout').click();
    assert.equal(parts().header.checked, true);
    assert.equal(parts().rows.value, '2');
    button(en.insert).click();
    assert.deepEqual(tags(editor.getHtml()), ['th,th,th', 'td,td,td']);
    assert.match(editor.getHtml(), /se-table--layout/);
  });
});

test('rows are clamped to 1–20; Enter in the rows field inserts', async () => {
  for (const [typed, count] of [['99', 20], ['0', 1], ['', 3]]) {
    await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
      toolbarButton('table').click();
      choose(parts().columns, 6);
      parts().header.click();
      type(parts().rows, typed);
      key(parts().rows, 'Enter');
      assert.equal(backdrop(), null, typed);
      const rows = tags(editor.getHtml());
      assert.equal(rows.length, count, typed);
      assert.equal(rows[0], 'td,td,td,td,td,td');
    });
  }
});

test('edit (the Table button inside a table): style and header row only, no Remove; Save without changes keeps the HTML', async () => {
  for (const html of [FIXTURES.table, FIXTURES.tableLayout, FIXTURES.tableLayoutHeader]) {
    await withEditor({ html }, ({ editor, tt, toolbarButton }) => {
      const expected = editor.getHtml();
      cursorInTable(tt);
      toolbarButton('table').click();
      const { radios, columns, rows, header } = parts();
      assert.equal(columns, null);
      assert.equal(rows, null);
      assert.equal(checkedStyle(), html === FIXTURES.table ? 'data' : 'layout');
      assert.equal(document.activeElement, radios.find((r) => r.checked));
      assert.equal(header.checked, html !== FIXTURES.tableLayout);
      assert.deepEqual(footer(), [
        ['span', 'se-spacer', ''],
        ['button', 'se-btn', en.cancel],
        ['button', 'se-btn se-btn--primary', en.save],
      ]);
      button(en.save).click();
      assert.equal(backdrop(), null);
      assert.equal(editor.getHtml(), expected);
    });
  }
});

test('edit: a first row that mixes th and td survives Save; ticking the header row makes it all th', async () => {
  const mixed = FIXTURES.table.replace('<th><p>Head 2</p></th>', '<td><p>Head 2</p></td>');
  await withEditor({ html: mixed }, ({ editor, tt, toolbarButton }) => {
    cursorInTable(tt);
    toolbarButton('table').click();
    assert.equal(parts().header.checked, false);
    button(en.save).click();
    assert.equal(editor.getHtml(), mixed);
    toolbarButton('table').click();
    parts().header.click();
    parts().header.click(); // back to how it opened: unchanged
    button(en.save).click();
    assert.equal(editor.getHtml(), mixed);
    toolbarButton('table').click();
    parts().header.click();
    button(en.save).click();
    assert.equal(editor.getHtml(), FIXTURES.table);
  });
});

test('edit: data table to Columns (header unticked) and back; the header row follows', async () => {
  await withEditor({ html: FIXTURES.table }, ({ editor, tt, toolbarButton }) => {
    cursorInTable(tt);
    toolbarButton('table').click();
    radio('layout').click();
    assert.equal(parts().header.checked, false);
    button(en.save).click();
    assert.equal(editor.getHtml(), FIXTURES.table.replace('class="se-table"', 'class="se-table se-table--layout"').replace(/<th>(.*?)<\/th>/g, '<td>$1</td>'));
    toolbarButton('table').click();
    assert.equal(checkedStyle(), 'layout');
    radio('data').click();
    assert.equal(parts().header.checked, false, 'the value it opened with');
    parts().header.click();
    button(en.save).click();
    assert.equal(editor.getHtml(), FIXTURES.table);
  });
});

test('edit inside a nested table changes the inner table only', async () => {
  await withEditor({ html: FIXTURES.tableLayoutNested }, ({ editor, tt, toolbarButton }) => {
    cursorInTable(tt, 1);
    toolbarButton('table').click();
    assert.equal(checkedStyle(), 'data');
    parts().header.click();
    button(en.save).click();
    assert.equal(editor.getHtml(), FIXTURES.tableLayoutNested.replace('<th><p>Head</p></th><th><p>Head 2</p></th>', '<td><p>Head</p></td><td><p>Head 2</p></td>'));
  });
});

test('relabel to vi keeps the values and the focus; labels are text, never markup', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('table').click();
    choose(parts().columns, 5);
    type(parts().rows, '7');
    radio('layout').click();
    parts().rows.focus();
    editor.setOptions({ labels: 'vi' });
    const { group, radios, columns, rows, header } = parts();
    assert.equal(document.activeElement, rows);
    assert.deepEqual([columns.value, rows.value, header.checked, checkedStyle()], ['5', '7', false, 'layout']);
    assert.equal(group.getAttribute('aria-label'), vi.tableStyle);
    assert.deepEqual(radios.map((r) => r.nextElementSibling.textContent), [vi.tableStyleData, vi.tableStyleLayout]);
    assert.deepEqual([...backdrop().querySelectorAll('.se-row > .se-field > span')].map((s) => s.textContent), [vi.columns, vi.rows]);
    assert.equal(header.nextElementSibling.textContent, vi.headerRow);
    assert.equal(backdrop().querySelector('.se-dialog__title').textContent, vi.table);
    assert.ok(button(vi.insert) && button(vi.cancel));
  });
  const hostile = '<img src=x onerror=alert(1)>';
  await withEditor({ html: '<p>x</p>', labels: { table: hostile, tableStyleLayout: hostile, rows: hostile } }, ({ toolbarButton }) => {
    toolbarButton('table').click();
    const b = backdrop();
    assert.equal(b.querySelector('img'), null);
    assert.equal(b.querySelector('.se-dialog__title').textContent, hostile);
    assert.equal(radio('layout').nextElementSibling.textContent, hostile);
  });
});

test('radio names are unique across two editors', async () => {
  await withEditor({ html: '<p>a</p>' }, async (a) => {
    await withEditor({ html: '<p>b</p>' }, async (b) => {
      a.toolbarButton('table').click();
      const first = parts().radios[0].name;
      b.toolbarButton('table').click();
      assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 2);
      assert.notEqual(parts().radios[0].name, first);
    });
  });
});

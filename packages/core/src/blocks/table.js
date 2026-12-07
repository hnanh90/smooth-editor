import { findParentNodeClosestToPos } from '@tiptap/core';
import { Table, createTable } from '@tiptap/extension-table';
import { TextSelection } from '@tiptap/pm/state';
import { clampInt } from '../util.js';
import { insertionPoint } from './insert.js';

/** Limits of the table dialog (JS only: C# never builds tables). */
export const TABLE_MAX_COLUMNS = 6;
export const TABLE_MAX_ROWS = 20;

const LAYOUT_CLASS = 'se-table--layout';

/** True when every cell of the first row is a header cell. */
export function isHeaderRow(table) {
  const row = table.firstChild;
  if (!row || row.childCount === 0) return false;
  for (let i = 0; i < row.childCount; i++) if (row.child(i).type.name !== 'tableHeader') return false;
  return true;
}

/**
 * Turns every cell of the table's first row into a header cell (`on`) or a body cell, keeping its attrs (spans
 * included). Only the first row changes: the old toggle also counted a one-row table as a header column. Cell
 * sizes do not change, so every position stays valid.
 */
export function setHeaderRow(tr, tablePos, table, on) {
  const row = table.firstChild;
  if (!row) return tr;
  const { tableHeader, tableCell } = tr.doc.type.schema.nodes;
  const type = on ? tableHeader : tableCell;
  row.forEach((cell, offset) => {
    if (cell.type !== type) tr.setNodeMarkup(tablePos + 2 + offset, type, cell.attrs);
  });
  return tr;
}

/**
 * Tiptap's table with a `layout` attribute: a column layout (no borders, equal columns, stacked on phones),
 * written as the class se-table--layout next to se-table.
 * <table class="se-table se-table--layout" style="min-width: …"><colgroup>…</colgroup><tbody>…</tbody></table>
 */
export const SmoothTable = Table.extend({
  parseHTML() {
    return [{ tag: 'table', priority: 1000 }];
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      layout: {
        default: false,
        parseHTML: (el) => el.classList.contains(LAYOUT_CLASS),
        renderHTML: (attrs) => (attrs.layout ? { class: LAYOUT_CLASS } : {}),
      },
    };
  },

  addCommands() {
    return {
      ...this.parent?.(),
      /** Header row on or off for the table around the selection (the innermost one), in one step. */
      toggleTableHeaderRow:
        () =>
        ({ state, tr, dispatch }) => {
          const found = findParentNodeClosestToPos(state.selection.$from, (n) => n.type.name === 'table');
          if (!found) return false;
          if (dispatch) setHeaderRow(tr, found.pos, found.node, !isHeaderRow(found.node));
          return true;
        },
    };
  },
});

/**
 * The table dialog. Insert: { layout, columns, rows, header }. Edit: { layout, header } (rows and columns change
 * through the context buttons); `header` is left out when the dialog did not change it, so a first row that mixes
 * th and td stays as it is.
 */
export const tableDialog = {
  defaults: () => ({ layout: false, columns: 3, rows: 3, header: true }),
  clean: (a) => ({
    layout: a.layout === true,
    columns: clampInt(a.columns, 1, TABLE_MAX_COLUMNS, 3),
    rows: clampInt(a.rows, 1, TABLE_MAX_ROWS, 3),
    header: typeof a.header === 'boolean' ? a.header : undefined,
  }),
  read: (node) => ({ layout: !!node.attrs.layout, header: isHeaderRow(node) }),
  apply(editor, pos, a) {
    if (pos === null) {
      const base = createTable(editor.schema, a.rows, a.columns, a.header ?? true);
      const table = base.type.create({ ...base.attrs, layout: a.layout }, base.content);
      // After a selected block, never over it; the cursor goes to the first cell. One step.
      return editor
        .chain()
        .focus()
        .command(({ tr }) => {
          const at = insertionPoint(tr.selection);
          const from = at ?? tr.selection.from;
          if (at === null) tr.replaceSelectionWith(table);
          else tr.insert(at, table);
          tr.setSelection(TextSelection.near(tr.doc.resolve(from + 1))).scrollIntoView();
          return true;
        })
        .run();
    }
    return editor
      .chain()
      .focus()
      .command(({ tr }) => {
        const node = tr.doc.nodeAt(pos);
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, layout: a.layout });
        if (typeof a.header === 'boolean') setHeaderRow(tr, pos, tr.doc.nodeAt(pos), a.header);
        return true;
      })
      .run();
  },
};

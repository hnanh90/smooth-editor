// Built-in Table dialog. Insert: the style (Table or Columns, focused first), the number of columns (1–6) and rows
// (1–20), and the header row. Edit (the Table button inside a table): the style and the header row only, no Remove
// (the table's context buttons delete it). Fields the user has not changed follow the style: going back to the
// style the dialog opened with, or choosing Table, gives back the rows and header row it opened with; switching to
// Columns from another style sets rows to 1 and unticks the header row. Fields the user changed always stay.

import { TABLE_MAX_COLUMNS, TABLE_MAX_ROWS } from '../../blocks/table.js';
import { el, field, formDialog, select } from './fields.js';
import { fromAttrs, toAttrs } from './state.js';
import { validate } from './validate.js';

const STYLES = [
  [false, 'tableStyleData'],
  [true, 'tableStyleLayout'],
];

/** Opens the Table dialog for `ctx`. Returns { relabel(labels), restyle(), hasFocus() }. */
export function openTableDialog({ ctx, attrs, labels, container, env }) {
  const state = fromAttrs('table', attrs);
  const initial = { ...state };
  const touched = { rows: false, header: false };

  const form = formDialog({
    ctx,
    labels,
    container,
    env,
    titleKey: 'table',
    isEdit: ctx.isEdit,
    onSave: () => {
      const errors = validate('table', state, { isEdit: ctx.isEdit });
      if (errors.length) {
        form.setErrors(errors);
        return;
      }
      const values = toAttrs('table', state);
      if (ctx.isEdit) {
        delete values.columns;
        delete values.rows;
        // An unchanged checkbox leaves the first row as it is (it may mix th and td).
        if (values.header === initial.header) delete values.header;
      }
      ctx.apply(values);
    },
  });
  const { bind, shell } = form;

  const header = el('input', { type: 'checkbox' });
  header.checked = state.header;
  header.addEventListener('change', () => {
    state.header = header.checked;
    touched.header = true;
  });

  let rows = null;
  if (!ctx.isEdit) {
    rows = el('input', { type: 'number', min: '1', max: String(TABLE_MAX_ROWS), step: '1' });
    rows.value = String(state.rows);
    rows.addEventListener('input', () => {
      state.rows = rows.value;
      touched.rows = true;
    });
  }

  /**
   * Untouched fields for the chosen style: the opening values for the opening style (so going away and back
   * changes nothing) and for Table; the Columns preset (one row, no header row) when switching to Columns.
   */
  const preset = (layout) => {
    const opening = layout === initial.layout || !layout;
    if (rows && !touched.rows) {
      state.rows = opening ? initial.rows : 1;
      rows.value = String(state.rows);
    }
    if (!touched.header) header.checked = state.header = opening ? initial.header : false;
  };

  const styles = el('div', { class: 'se-variants', role: 'radiogroup' });
  bind.attr(styles, 'aria-label', 'tableStyle');
  let checked = null;
  for (const [layout, key] of STYLES) {
    const radio = el('input', { type: 'radio', name: `${shell.id}-style`, value: layout ? 'layout' : 'data' });
    radio.checked = layout === state.layout;
    if (radio.checked) checked = radio;
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      state.layout = layout;
      preset(layout);
    });
    const option = el('label');
    option.append(radio, bind.text(el('span'), key));
    styles.append(option);
  }
  form.body.append(field(bind, 'tableStyle', styles, 'div'));

  if (rows) {
    const columns = select(
      bind,
      Array.from({ length: TABLE_MAX_COLUMNS }, (_, i) => ({ value: String(i + 1), text: String(i + 1) })),
      state.columns,
      (v) => (state.columns = Number(v)),
    );
    const row = el('div', { class: 'se-row' });
    row.append(field(bind, 'columns', columns), field(bind, 'rows', rows));
    form.body.append(row);
  }

  const check = el('label', { class: 'se-check' });
  check.append(header, bind.text(el('span'), 'headerRow'));
  form.body.append(check);

  form.open(checked);
  return form.api;
}

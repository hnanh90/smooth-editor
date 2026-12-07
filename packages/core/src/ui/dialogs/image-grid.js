// Built-in Image grid dialog: columns (1–4); width and alignment only for a single column; then the images.

import { GRID_ALIGN_LABELS, GRID_WIDTHS } from '../../enums.js';
import { field, formDialog, el, select } from './fields.js';
import { createItems } from './items.js';
import { itemsUpload } from './upload.js';
import { fromAttrs, toAttrs } from './state.js';
import { validate } from './validate.js';

/** Opens the Image grid dialog for `ctx`. Returns { relabel(labels), restyle(), hasFocus() }. */
export function openImageGridDialog({ ctx, attrs, labels, container, env }) {
  const state = fromAttrs('imageGrid', attrs);

  const form = formDialog({
    ctx,
    labels,
    container,
    env,
    titleKey: 'imageGrid',
    isEdit: ctx.isEdit,
    onRemove: ctx.isEdit ? () => ctx.remove() : null,
    onSave: () => {
      const values = { ...state, items: items.items() };
      const errors = validate('imageGrid', values, { requireAltText: env?.requireAltText?.() ?? true, isEdit: ctx.isEdit });
      if (errors.length) form.setErrors(errors);
      else ctx.apply(toAttrs('imageGrid', values));
    },
  });
  const { bind } = form;

  const row = el('div', { class: 'se-row' });
  const columns = select(
    bind,
    [1, 2, 3, 4].map((c) => ({ value: String(c), text: String(c) })),
    state.columns,
    (v) => {
      state.columns = Number(v);
      showSize();
    },
  );
  const width = field(
    bind,
    'imageWidth',
    select(bind, GRID_WIDTHS.map((w) => ({ value: String(w), text: `${w}%` })), state.width, (v) => (state.width = Number(v))),
  );
  const align = field(
    bind,
    'imageAlign',
    select(bind, Object.entries(GRID_ALIGN_LABELS).map(([value, key]) => ({ value, key })), state.align, (v) => (state.align = v)),
  );
  row.append(field(bind, 'columns', columns));
  /** Width and alignment apply to a single column only: shown then, out of the dialog otherwise (values kept). */
  const showSize = () => {
    if (state.columns === 1) row.append(width, align);
    else {
      width.remove();
      align.remove();
    }
  };
  showSize();

  const items = createItems(bind, state.items);
  const source = env?.upload?.();
  if (source) items.uploadSlot.append(itemsUpload({ form, ctx, source, items }));
  form.body.append(row, items.element);

  form.open(columns);
  return form.api;
}

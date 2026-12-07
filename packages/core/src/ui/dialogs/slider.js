// Built-in Slider dialog: aspect ratio and autoplay (seconds, 0 = off; stored in ms); then the images.

import { SLIDER_RATIOS } from '../../enums.js';
import { el, field, formDialog, select } from './fields.js';
import { createItems } from './items.js';
import { itemsUpload } from './upload.js';
import { fromAttrs, toAttrs } from './state.js';
import { validate } from './validate.js';

/** Opens the Slider dialog for `ctx`. Returns { relabel(labels), restyle(), hasFocus() }. */
export function openSliderDialog({ ctx, attrs, labels, container, env }) {
  const state = fromAttrs('slider', attrs);

  const form = formDialog({
    ctx,
    labels,
    container,
    env,
    titleKey: 'slider',
    isEdit: ctx.isEdit,
    onRemove: ctx.isEdit ? () => ctx.remove() : null,
    onSave: () => {
      const values = { ...state, items: items.items() };
      const errors = validate('slider', values, { requireAltText: env?.requireAltText?.() ?? true, isEdit: ctx.isEdit });
      if (errors.length) form.setErrors(errors);
      else ctx.apply(toAttrs('slider', values));
    },
  });
  const { bind } = form;

  const ratio = select(
    bind,
    SLIDER_RATIOS.map((r) => ({ value: r, text: r.replace('/', ' : ') })),
    state.ratio,
    (v) => (state.ratio = v),
  );
  const autoplay = el('input', { type: 'number', min: '0', max: '60', step: '1' });
  autoplay.value = String(state.seconds);
  // Read as typed; a non-numeric entry counts as 0 and the value is clamped to 0–60 on Save.
  autoplay.addEventListener('input', () => (state.seconds = autoplay.value));
  const row = el('div', { class: 'se-row' });
  row.append(field(bind, 'ratio', ratio), field(bind, 'autoplay', autoplay));

  const items = createItems(bind, state.items);
  const source = env?.upload?.();
  if (source) items.uploadSlot.append(itemsUpload({ form, ctx, source, items }));
  form.body.append(row, items.element);

  form.open(ratio);
  return form.api;
}

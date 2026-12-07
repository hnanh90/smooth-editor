// Built-in Badge dialog: the text (focused first, at most 60 characters) and the colour, picked from radio
// buttons that preview each variant with the text (or the variant's name while the text is blank).

import { BADGE_VARIANTS } from '../../enums.js';
import { variantLabel } from '../../labels.js';
import { el, field, formDialog } from './fields.js';
import { fromAttrs, toAttrs } from './state.js';
import { validate } from './validate.js';

/** Opens the Badge dialog for `ctx`. Returns { relabel(labels), restyle(), hasFocus() }. */
export function openBadgeDialog({ ctx, attrs, labels, container, env }) {
  const state = fromAttrs('badge', attrs);

  const form = formDialog({
    ctx,
    labels,
    container,
    env,
    titleKey: 'badge',
    isEdit: ctx.isEdit,
    onRemove: ctx.isEdit ? () => ctx.remove() : null,
    onSave: () => {
      const errors = validate('badge', state, { isEdit: ctx.isEdit });
      if (errors.length) form.setErrors(errors);
      else ctx.apply(toAttrs('badge', state));
    },
  });
  const { bind, shell } = form;

  const text = el('input', { type: 'text', maxlength: '60' });
  text.value = state.text;

  const variants = el('div', { class: 'se-variants se-content', role: 'radiogroup' });
  bind.attr(variants, 'aria-label', 'color');
  const previews = [];
  for (const v of BADGE_VARIANTS) {
    const radio = el('input', { type: 'radio', name: `${shell.id}-variant`, value: v });
    radio.checked = v === state.variant;
    radio.addEventListener('change', () => {
      if (radio.checked) state.variant = v;
    });
    const preview = el('span', { class: `se-badge se-badge--${v}` });
    previews.push([preview, v]);
    const option = el('label');
    option.append(radio, preview);
    variants.append(option);
  }
  /** Each preview shows the trimmed text, or the variant's label while the text is blank. */
  const renderPreviews = (l) => {
    const t = state.text.trim();
    for (const [preview, v] of previews) preview.textContent = t || variantLabel(l, v);
  };
  bind.fn(renderPreviews);
  text.addEventListener('input', () => {
    state.text = text.value;
    renderPreviews(bind.labels);
  });

  form.body.append(field(bind, 'badgeText', text), field(bind, 'color', variants, 'div'));
  form.open(text);
  return form.api;
}

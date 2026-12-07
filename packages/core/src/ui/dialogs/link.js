// Built-in Link dialog: URL (focused first, with a hint) and the text used when nothing is selected.
// Inserting: Cancel and Insert. Editing a link the cursor is in: Remove (unlinks), Cancel and Save.
// Enter in a field saves.

import { el, field, formDialog } from './fields.js';
import { fromAttrs, toAttrs } from './state.js';
import { validate } from './validate.js';

/**
 * Opens the Link dialog for `ctx` (a dialog context), prefilled with `attrs.href`.
 * The dialog closes when the context closes (ctx.signal). Returns { relabel(labels), restyle(), hasFocus() }.
 */
export function openLinkDialog({ ctx, attrs, labels, container, env }) {
  const state = fromAttrs('link', attrs);
  const isEdit = state.href.trim() !== '';

  const form = formDialog({
    ctx,
    labels,
    container,
    env,
    titleKey: 'link',
    isEdit,
    onRemove: isEdit ? () => ctx.apply({ href: '' }) : null,
    onSave: () => {
      state.href = url.value;
      state.text = text.value;
      const errors = validate('link', state);
      if (errors.length) form.setErrors(errors);
      else ctx.apply(toAttrs('link', state));
    },
  });
  const { bind } = form;

  const url = el('input', { type: 'url', placeholder: 'https://' });
  url.value = state.href;
  const urlField = field(bind, 'linkUrl', url);
  urlField.append(bind.text(el('small'), 'linkHint'));

  const text = el('input', { type: 'text' });
  form.body.append(urlField, field(bind, 'linkText', text));

  form.open(url);
  return form.api;
}

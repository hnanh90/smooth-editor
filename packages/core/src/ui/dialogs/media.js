// Built-in Media dialog (image beside text): the image URL (focused first) with a thumbnail, its alt text, Upload
// (when the editor has an upload source), the side and the size of the image. Editing shows a hint that Remove
// deletes the text too.

import { MEDIA_SIDE_LABELS, MEDIA_SIZE_LABELS } from '../../enums.js';
import { safeUrl } from '../../util.js';
import { el, field, formDialog, select, thumb } from './fields.js';
import { fromAttrs, toAttrs } from './state.js';
import { altFromFileName, uploadButton } from './upload.js';
import { validate } from './validate.js';

/** Opens the Media dialog for `ctx`. Returns { relabel(labels), restyle(), hasFocus() }. */
export function openMediaDialog({ ctx, attrs, labels, container, env }) {
  const state = fromAttrs('media', attrs);

  const form = formDialog({
    ctx,
    labels,
    container,
    env,
    titleKey: 'media',
    isEdit: ctx.isEdit,
    onRemove: ctx.isEdit ? () => ctx.remove() : null,
    onSave: () => {
      const errors = validate('media', state, { requireAltText: env?.requireAltText?.() ?? true, isEdit: ctx.isEdit });
      if (errors.length) form.setErrors(errors);
      else ctx.apply(toAttrs('media', state));
    },
  });
  const { bind } = form;

  const item = el('div', { class: 'se-item' });
  let preview = thumb(safeUrl(state.src));
  const src = el('input', { type: 'url' });
  bind.attr(src, 'placeholder', 'imageUrl');
  bind.attr(src, 'aria-label', 'imageUrl');
  src.value = state.src;
  const alt = el('input', { type: 'text' });
  bind.attr(alt, 'placeholder', 'altText');
  bind.attr(alt, 'aria-label', 'altText');
  alt.value = state.alt;
  const fields = el('div', { class: 'se-item__fields' });
  fields.append(src, alt);
  item.append(preview, fields);

  const showThumb = () => {
    const next = thumb(safeUrl(state.src));
    preview.replaceWith(next);
    preview = next;
  };
  src.addEventListener('input', () => {
    state.src = src.value;
    showThumb();
  });
  alt.addEventListener('input', () => {
    state.alt = alt.value;
  });

  const options = (map) => Object.entries(map).map(([value, key]) => ({ value, key }));
  const row = el('div', { class: 'se-row' });
  row.append(
    field(bind, 'imageSide', select(bind, options(MEDIA_SIDE_LABELS), state.side, (v) => (state.side = v))),
    field(bind, 'imageSize', select(bind, options(MEDIA_SIZE_LABELS), state.size, (v) => (state.size = v))),
  );

  form.body.append(item);
  const source = env?.upload?.();
  if (source) {
    // One file. On success it becomes the image; its name becomes the alt text only when that is blank.
    const onResults = ([first]) => {
      if (!first) return [];
      if (!first.url) return [{ key: 'errorUpload', arg: first.name }];
      state.src = src.value = first.url;
      showThumb();
      if (state.alt.trim() === '') state.alt = alt.value = altFromFileName(first.name);
      return [];
    };
    const upload = el('div', { class: 'se-upload' });
    upload.append(uploadButton({ form, ctx, source, multiple: false, onResults }));
    form.body.append(upload);
  }
  form.body.append(row);
  if (ctx.isEdit) form.body.append(bind.text(el('small', { class: 'se-hint' }), 'mediaRemoveHint'));

  form.open(src);
  return form.api;
}

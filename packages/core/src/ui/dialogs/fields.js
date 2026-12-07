// Small DOM builders shared by the built-in dialogs, and formDialog(): the shell, footer, errors and focus
// handling every dialog has. DOM is built with createElement, textContent and setAttribute only.

import { formatLabel } from '../../format.js';
import { icon } from '../icons.js';
import { createBinder } from './bind.js';
import { mountDialog } from './host.js';

/** An element with attributes (null/undefined values are skipped) and an optional text. */
export function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) if (value != null) node.setAttribute(name, String(value));
  if (text != null) node.textContent = text;
  return node;
}

/** `label.se-field > span(label) + control` (pass tag 'div' when the control is not a single form element). */
export function field(bind, key, control, tag = 'label') {
  const wrap = el(tag, { class: 'se-field' });
  wrap.append(bind.text(el('span'), key), control);
  return wrap;
}

/**
 * A <select> with `options` [{ value, text } | { value, key }] (key: a label key, kept up to date) and the
 * current `value`. `onChange(value)` gets the selected value as a string.
 */
export function select(bind, options, value, onChange) {
  const node = el('select');
  for (const o of options) {
    const option = el('option', { value: o.value });
    if (o.key) bind.text(option, o.key);
    else option.textContent = o.text;
    node.append(option);
  }
  node.value = String(value);
  node.addEventListener('change', () => onChange(node.value));
  return node;
}

/** A text button (`se-btn` plus `cls`) whose text is the label `key`. */
export function textButton(bind, key, cls, onClick) {
  const button = el('button', { type: 'button', class: cls ? `se-btn ${cls}` : 'se-btn' });
  if (key) bind.text(button, key);
  if (onClick) button.addEventListener('click', onClick);
  return button;
}

/** An icon button whose title and aria-label are the label `key`. */
export function iconButton(bind, name, key, cls, onClick) {
  const button = el('button', { type: 'button', class: cls ? `se-btn se-btn--icon ${cls}` : 'se-btn se-btn--icon' });
  bind.attr(button, 'title', key);
  bind.attr(button, 'aria-label', key);
  button.append(icon(name));
  if (onClick) button.addEventListener('click', onClick);
  return button;
}

/** The thumbnail of an image URL: <img> only for a URL that passed safeUrl, else an empty box. */
export function thumb(src) {
  return src ? el('img', { class: 'se-item__thumb', src, alt: '' }) : el('div', { class: 'se-item__thumb' });
}

/** The text of an error { key, arg? } in `labels`. */
export const errorText = (labels, e) => (e.arg === undefined ? labels[e.key] ?? '' : formatLabel(labels[e.key], e.arg));

/**
 * The parts every built-in dialog shares. Mounts the shell titled with the label `titleKey`, then the footer:
 *   [Remove (danger, when `onRemove` is given)] · spacer · Cancel · Save (isEdit) / Insert.
 * Cancel, Esc, the close button and the backdrop call ctx.cancel(); the primary button and Enter call `onSave`
 * unless the dialog is busy (uploading).
 * Returns { shell, bind, body, setErrors(list), addErrors(list), setBusy(busy), busy(), open(focusEl), api }.
 * Call open() once the body is built; return `api` ({ relabel, restyle, hasFocus }) to the editor.
 */
export function formDialog({ ctx, labels, container, env, titleKey, isEdit, onRemove, onSave }) {
  const bind = createBinder(labels);
  let errors = [];
  let busy = false;

  const save = () => {
    if (!busy && !ctx.closed) onSave();
  };
  const shell = mountDialog({
    container,
    title: labels[titleKey],
    labels,
    onCancel: () => ctx.cancel(),
    onSubmit: save,
    styleFrom: env?.styleFrom,
  });
  bind.fn((l) => {
    shell.setTitle(l[titleKey]);
    shell.relabel(l);
  });

  if (onRemove) shell.foot.append(textButton(bind, 'remove', 'se-btn--danger', () => onRemove()));
  const primary = textButton(bind, isEdit ? 'save' : 'insert', 'se-btn--primary', save);
  shell.foot.append(el('span', { class: 'se-spacer' }), textButton(bind, 'cancel', null, () => ctx.cancel()), primary);

  const showErrors = () => shell.setErrors(errors.map((e) => errorText(bind.labels, e)));
  bind.fn(() => {
    if (errors.length) showErrors();
  });

  return {
    shell,
    bind,
    body: shell.body,
    setErrors(list) {
      errors = [...(list ?? [])];
      showErrors();
    },
    addErrors(list) {
      errors = [...errors, ...(list ?? [])];
      showErrors();
    },
    setBusy(value) {
      busy = !!value;
      primary.disabled = busy;
    },
    busy: () => busy,
    open(focusEl) {
      ctx.signal.addEventListener('abort', () => shell.close(), { once: true });
      if (ctx.signal.aborted) shell.close();
      else shell.focusFirst(focusEl);
    },
    api: {
      relabel: (l) => bind.relabel(l),
      restyle: () => shell.restyle(),
      hasFocus: () => shell.backdrop.contains(document.activeElement),
    },
  };
}

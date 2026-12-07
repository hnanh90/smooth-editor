// Modal dialog shell of the built-in dialogs (smooth-editor.css styles it):
//   div.se-dialog-backdrop
//     div.se-dialog[role=dialog][aria-modal=true][aria-labelledby]
//       div.se-dialog__head > h2.se-dialog__title + button.se-btn.se-btn--icon (close)
//       div.se-dialog__body > (content) + p.se-error[role=alert]*
//       div.se-dialog__foot > (buttons)
// DOM is built with createElement, textContent and setAttribute only.

import { icon } from '../icons.js';
import { copyVariables } from './vars.js';

// Ids stay unique even when two copies of the bundle run on one page.
const ID_PREFIX = `se-dlg-${Math.random().toString(36).slice(2, 8)}-`;
let counter = 0;

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Inputs where Enter submits the dialog (buttons and selects keep their own Enter). */
const NO_SUBMIT_TYPES = new Set(['radio', 'checkbox', 'file', 'button', 'submit', 'reset', 'image']);

/** Enabled, not hidden, focusable elements inside `root`, in document order. */
function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(
    (el) => !el.disabled && !el.closest('[hidden]') && el.getAttribute('type') !== 'hidden',
  );
}

/**
 * Mounts an empty dialog into `container`. Esc, the close button and a click on the backdrop call `onCancel`;
 * Enter in a text-like input calls `onSubmit` (not while an IME composes); Tab and Shift+Tab stay inside.
 * The computed --se-* and --se-ui-* variables of `styleFrom` are copied onto the backdrop (again on restyle()).
 * Returns { id, backdrop, dialog, body, foot, setTitle(text), setErrors(messages), relabel(labels), restyle(),
 *           focusFirst(el), close() }.
 */
export function mountDialog({ container, title, labels, onCancel, onSubmit, styleFrom }) {
  const id = `${ID_PREFIX}${++counter}`;
  const cancel = () => onCancel?.();

  const backdrop = document.createElement('div');
  backdrop.className = 'se-dialog-backdrop';

  const dialog = document.createElement('div');
  dialog.className = 'se-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', `${id}-title`);
  // Clicks on text inside the dialog keep focus in it (so Esc and the Tab trap keep working).
  dialog.setAttribute('tabindex', '-1');

  const head = document.createElement('div');
  head.className = 'se-dialog__head';
  const heading = document.createElement('h2');
  heading.className = 'se-dialog__title';
  heading.id = `${id}-title`;
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'se-btn se-btn--icon';
  closeButton.append(icon('x'));
  closeButton.addEventListener('click', cancel);
  head.append(heading, closeButton);

  const body = document.createElement('div');
  body.className = 'se-dialog__body';
  const foot = document.createElement('div');
  foot.className = 'se-dialog__foot';

  dialog.append(head, body, foot);
  backdrop.append(dialog);

  const setTitle = (text) => {
    heading.textContent = text;
  };
  const relabel = (l) => {
    closeButton.setAttribute('aria-label', l.close);
    closeButton.setAttribute('title', l.close);
  };
  const setErrors = (messages) => {
    for (const p of body.querySelectorAll(':scope > p.se-error')) p.remove();
    for (const message of messages ?? []) {
      const p = document.createElement('p');
      p.className = 'se-error';
      p.setAttribute('role', 'alert');
      p.textContent = message;
      body.append(p);
    }
  };
  const restyle = () => copyVariables(styleFrom, backdrop);
  setTitle(title ?? '');
  if (labels) relabel(labels);
  restyle();

  // A backdrop click cancels only when the press started on the backdrop too: a text selection dragged out of
  // an input must not close the dialog. Pressing on the backdrop keeps focus where it is.
  let downOnBackdrop = false;
  const onMouseDown = (e) => {
    downOnBackdrop = e.target === backdrop;
    if (downOnBackdrop) e.preventDefault();
  };
  const onClick = (e) => {
    const hit = downOnBackdrop && e.target === backdrop;
    downOnBackdrop = false;
    if (hit) cancel();
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
      return;
    }
    if (e.key === 'Enter') {
      // Enter that ends an IME composition must not submit.
      if (e.isComposing || e.keyCode === 229 || e.defaultPrevented) return;
      const t = e.target;
      if (t?.localName !== 'input' || NO_SUBMIT_TYPES.has(String(t.type).toLowerCase())) return;
      e.preventDefault();
      onSubmit?.();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables(dialog);
    if (!items.length) {
      e.preventDefault();
      dialog.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !dialog.contains(active) || active === dialog)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };
  backdrop.addEventListener('mousedown', onMouseDown);
  backdrop.addEventListener('click', onClick);
  backdrop.addEventListener('keydown', onKeyDown);

  (container ?? document.body).append(backdrop);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.removeEventListener('mousedown', onMouseDown);
    backdrop.removeEventListener('click', onClick);
    backdrop.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  };

  const focusFirst = (el) => (el ?? focusables(body)[0] ?? focusables(dialog)[0] ?? dialog).focus();

  return { id, backdrop, dialog, body, foot, setTitle, setErrors, relabel, restyle, focusFirst, close };
}

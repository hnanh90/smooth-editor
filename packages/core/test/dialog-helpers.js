// Shared helpers of the built-in dialog tests: an editor on a root attached to the document, the open dialog,
// and key, mouse and input events.
import { createEditor } from '../src/index.js';

export const frame = () => new Promise((resolve) => setTimeout(resolve, 40));

/** The open dialog's backdrop (the last one), or null. */
export const backdrop = () => [...document.querySelectorAll('.se-dialog-backdrop')].at(-1) ?? null;

/** The button of the open dialog whose text is `label`. */
export const button = (label) => [...(backdrop()?.querySelectorAll('button') ?? [])].find((b) => b.textContent === label);

/** The footer of the open dialog as [tag, class, text] rows. */
export const footer = () =>
  [...backdrop().querySelector('.se-dialog__foot').children].map((c) => [c.localName, c.className, c.textContent]);

/** The error texts of the open dialog. */
export const errors = () => [...backdrop().querySelectorAll('.se-dialog__body > p.se-error')].map((p) => p.textContent);

export const key = (target, k, init = {}) =>
  target.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
export const mouse = (target, type) => target.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true }));

/** Sets an input's value and fires `input` (and `change`), as typing would. */
export function type(input, value) {
  input.value = value;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
}

/** Picks a <select> value and fires `change`. */
export function choose(select, value) {
  select.value = String(value);
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
}

/**
 * Creates an editor (built-in toolbar unless the options say otherwise) on a root attached to the document;
 * `fn(ctx)`; then destroys it and removes any dialog left over.
 * ctx: { editor, root, surface, tt, toolbarButton(type) }
 */
export async function withEditor(options, fn) {
  const root = document.createElement('div');
  document.body.append(root);
  const editor = createEditor(root, options);
  const surface = root.querySelector('.ProseMirror');
  const tt = surface.editor;
  const toolbarButton = (type) => root.querySelector(`[data-se-dialog="${type}"]`);
  try {
    await fn({ editor, root, surface, tt, toolbarButton });
  } finally {
    editor.destroy();
    root.remove();
    for (const b of document.querySelectorAll('.se-dialog-backdrop')) b.remove();
    await frame(); // let Tiptap's delayed focus run before the next test
  }
}

/** Positions of every node of `name` in the document, in order. */
export function positions(tt, name) {
  const out = [];
  tt.state.doc.descendants((n, p) => {
    if (n.type.name === name) out.push(p);
  });
  return out;
}

/**
 * Double-clicks the node at `pos` the way ProseMirror reports it: the clicked position (here the far side of
 * the node), the node and its own position. True when a handler took it.
 */
export function doubleClick(tt, pos) {
  const node = tt.state.doc.nodeAt(pos);
  const event = new window.MouseEvent('dblclick', { bubbles: true });
  return !!tt.view.someProp('handleDoubleClickOn', (f) => f(tt.view, pos + node.nodeSize, node, pos, event, true));
}

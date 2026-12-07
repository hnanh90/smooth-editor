// Drives the real editor core (createEditor) without a toolbar.
import { createEditor } from '../src/index.js';

/** Creates an editor with `html`, returns its HTML, and destroys it. */
export function readBack(html, options = {}) {
  const editor = createEditor(document.createElement('div'), { ...options, html, toolbar: false });
  try {
    return editor.getHtml();
  } finally {
    editor.destroy();
  }
}

/** Loads html with setHtml (the path used after the first render), returns the HTML. */
export function readBackViaSetHtml(html, options = {}) {
  const editor = createEditor(document.createElement('div'), { ...options, html: '', toolbar: false });
  try {
    editor.setHtml(html);
    return editor.getHtml();
  } finally {
    editor.destroy();
  }
}

/** Parses an HTML fragment into a <template> content fragment. */
export function fragment(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  return tpl.content;
}

/** Pastes html into an empty editor through ProseMirror's paste path (transformPastedHTML included), returns the HTML. */
export function readBackViaPaste(html, options = {}) {
  const root = document.createElement('div');
  const editor = createEditor(root, { ...options, html: '', toolbar: false });
  try {
    const { view } = root.querySelector('.ProseMirror').editor;
    // jsdom has no ClipboardEvent: a plain paste event with a DataTransfer-like stub stands in for it.
    const event = new window.Event('paste');
    const data = { 'text/html': html, 'text/plain': '' };
    event.clipboardData = { getData: (type) => data[type] ?? '', types: Object.keys(data), files: [] };
    view.pasteHTML(html, event);
    return editor.getHtml();
  } finally {
    editor.destroy();
  }
}

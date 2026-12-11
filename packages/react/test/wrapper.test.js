// <SmoothEditor> (index.js, imported as @hnanh90/smooth-editor-react through its exports map) over the built core
// (packages/core/dist), with React 19 and react-dom in jsdom: mount and StrictMode, the controlled value and its echo
// guard, live and fixed-at-mount props, an adopted toolbar, onOpenDialog, the ref handle, unmount, and server rendering
// without a DOM (in a child process).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { act, Activity, createElement as h, createRef, Fragment, StrictMode, Suspense, use, useRef } from 'react';
import { createRoot } from 'react-dom/client';

const pkg = new URL('../', import.meta.url);
const dist = new URL('../../core/dist/', import.meta.url);
const skip = existsSync(fileURLToPath(new URL('index.js', dist))) ? false : 'packages/core/dist is missing: run `npm run build` first';
const { SmoothEditor } = skip ? {} : await import('@hnanh90/smooth-editor-react');
const { locales } = skip ? {} : await import('@hnanh90/smooth-editor');

const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
/** Lets timers run inside act(), so React applies what onChange did. */
const wait = (ms = 5) => act(() => sleep(ms));
/** The Tiptap editor inside a container (tests only). */
const tiptap = (container) => container.querySelector('.ProseMirror').editor;
/** Types `text` at the end of the last text block, as the user would. */
function type(container, text) {
  const ed = tiptap(container);
  ed.commands.insertContentAt(ed.state.doc.content.size - 1, text);
}

/** Renders `element` into a fresh container; rerender() renders the next element (a parent re-render). */
async function render(element) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return {
    container,
    async rerender(next) {
      await act(async () => root.render(next));
    },
    async unmount() {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

test("'use client' is the first statement of index.js", () => {
  const source = readFileSync(new URL('index.js', pkg), 'utf8');
  assert.ok(source.startsWith("'use client';\n"), source.slice(0, 40));
});

test('mounts one editor inside div.se-editor-root > div.se-editor-root__mount, also under StrictMode', { skip }, async () => {
  const ref = createRef();
  const { container, unmount } = await render(
    h(StrictMode, null, h(SmoothEditor, { ref, defaultValue: '<p>a</p>', id: 'body', className: 'mine' })),
  );
  try {
    const root = container.firstElementChild;
    assert.equal(root.id, 'body');
    assert.equal(root.className, 'se-editor-root mine');
    const mount = root.firstElementChild;
    assert.equal(mount.className, 'se-editor-root__mount');
    assert.equal(mount.children.length, 1, 'one frame after the double mount');
    assert.equal(container.querySelectorAll('.se-editor').length, 1);
    assert.equal(container.querySelectorAll('.ProseMirror').length, 1);
    assert.equal(ref.current.getHtml(), '<p>a</p>');
  } finally {
    await unmount();
  }
});

test('controlled value: each edit reaches onChange once, its echo keeps the document, a new value replaces it silently', { skip }, async () => {
  const changes = [];
  const ref = createRef();
  const props = { ref, value: '<p>a</p>', changeDelay: 0, onChange: (html) => changes.push(html) };
  const { container, rerender, unmount } = await render(h(SmoothEditor, props));
  try {
    type(container, 'b');
    await wait();
    assert.deepEqual(changes, ['<p>ab</p>']);
    const doc = tiptap(container).state.doc;
    await rerender(h(SmoothEditor, { ...props, value: '<p>ab</p>' }));
    assert.equal(tiptap(container).state.doc, doc, 'the echo did not replace the content');
    // Controlled: a parent that did not store the reported HTML and re-renders with its older value puts it back.
    await rerender(h(SmoothEditor, { ...props, value: '<p>a</p>' }));
    assert.equal(ref.current.getHtml(), '<p>a</p>');
    await rerender(h(SmoothEditor, { ...props, value: '<h2>New</h2>' }));
    assert.equal(ref.current.getHtml(), '<h2>New</h2>');
    await wait();
    assert.deepEqual(changes, ['<p>ab</p>'], 'no onChange for a new value');
    // A raw value the editor normalizes: set once, its echo and the normalized HTML change nothing.
    await rerender(h(SmoothEditor, { ...props, value: 'plain' }));
    const normalized = tiptap(container).state.doc;
    await rerender(h(SmoothEditor, { ...props, value: 'plain' }));
    assert.equal(tiptap(container).state.doc, normalized);
  } finally {
    await unmount();
  }
});

test('defaultValue is read at mount; without value or defaultValue the editor is empty', { skip }, async () => {
  const ref = createRef();
  const { rerender, unmount } = await render(h(SmoothEditor, { ref, defaultValue: '<p>first</p>' }));
  try {
    await rerender(h(SmoothEditor, { ref, defaultValue: '<p>second</p>' }));
    assert.equal(ref.current.getHtml(), '<p>first</p>');
  } finally {
    await unmount();
  }
  const empty = await render(h(SmoothEditor, { ref }));
  try {
    assert.equal(ref.current.getHtml(), '');
  } finally {
    await empty.unmount();
  }
});

test('the callbacks are the latest props: onChange, onDirty, onFocus, onBlur', { skip }, async () => {
  const calls = [];
  const callbacks = (tag) => ({
    onChange: (html) => calls.push(`${tag} change ${html}`),
    onDirty: () => calls.push(`${tag} dirty`),
    onFocus: () => calls.push(`${tag} focus`),
    onBlur: () => calls.push(`${tag} blur`),
  });
  const { container, rerender, unmount } = await render(h(SmoothEditor, { defaultValue: '<p>a</p>', changeDelay: 0, ...callbacks('old') }));
  try {
    await rerender(h(SmoothEditor, { defaultValue: '<p>a</p>', changeDelay: 0, ...callbacks('new') }));
    type(container, 'b');
    await wait();
    const ed = tiptap(container);
    ed.emit('focus', { editor: ed, event: new window.FocusEvent('focus'), transaction: ed.state.tr });
    ed.emit('blur', { editor: ed, event: new window.FocusEvent('blur'), transaction: ed.state.tr });
    assert.deepEqual(calls, ['new dirty', 'new change <p>ab</p>', 'new focus', 'new blur']);
  } finally {
    await unmount();
  }
});

test('outputMode and theme: onChange gets the re-serialized HTML once; an equal theme object changes nothing', { skip }, async () => {
  const changes = [];
  const base = { value: '<p><a href="https://example.com/">x</a></p>', onChange: (html) => changes.push(html) };
  const { rerender, unmount } = await render(h(SmoothEditor, base));
  try {
    await rerender(h(SmoothEditor, { ...base, outputMode: 'inline' }));
    assert.equal(changes.length, 1);
    assert.match(changes[0], /style="/);
    // The parent stores it; a value equal to the last emitted HTML is an echo.
    const inline = { ...base, value: changes[0], outputMode: 'inline' };
    await rerender(h(SmoothEditor, { ...inline, theme: { radius: '9px' } }));
    assert.equal(changes.length, 1, 'a theme value the HTML does not use: no onChange');
    await rerender(h(SmoothEditor, { ...inline, theme: { accent: '#123456' } }));
    assert.equal(changes.length, 2);
    assert.match(changes[1], /#123456/);
    await rerender(h(SmoothEditor, { ...inline, value: changes[1], theme: { accent: '#123456' } }));
    assert.equal(changes.length, 2, 'a new theme object with the same values');
    // Removing the prop goes back to the default (classes).
    await rerender(h(SmoothEditor, { ...base, value: changes[1] }));
    assert.equal(changes.length, 3);
    assert.doesNotMatch(changes[2], /style="/);
  } finally {
    await unmount();
  }
});

test('a new value and an output mode in the same render: the new value, re-serialized', { skip }, async () => {
  const changes = [];
  const base = { value: '<p>a</p>', onChange: (html) => changes.push(html) };
  const { rerender, unmount } = await render(h(SmoothEditor, base));
  try {
    await rerender(h(SmoothEditor, { ...base, value: '<p><a href="https://example.com/">new</a></p>', outputMode: 'inline' }));
    assert.equal(changes.length, 1);
    assert.match(changes[0], /new<\/a>/);
    assert.match(changes[0], /style="/);
  } finally {
    await unmount();
  }
});

test('labels relabel the toolbar; placeholder applies live', { skip }, async () => {
  const { container, rerender, unmount } = await render(h(SmoothEditor, { labels: 'en' }));
  try {
    const title = () => container.querySelector('[data-se-cmd="bold"]').getAttribute('title');
    assert.equal(title(), locales.en.bold);
    await rerender(h(SmoothEditor, { labels: 'vi' }));
    assert.equal(title(), locales.vi.bold);
    await rerender(h(SmoothEditor, { labels: { ...locales.en, bold: 'Heavy' } }));
    assert.equal(title(), 'Heavy');
    await rerender(h(SmoothEditor, { labels: 'vi', placeholder: 'Viết…' }));
    assert.equal(title(), locales.vi.bold);
    assert.equal(container.querySelector('p.is-editor-empty').dataset.placeholder, 'Viết…');
  } finally {
    await unmount();
  }
});

test('readOnly toggles the wrapper class, the built-in toolbar and editing', { skip }, async () => {
  const { container, rerender, unmount } = await render(h(SmoothEditor, { readOnly: true }));
  try {
    const root = container.firstElementChild;
    const toolbar = container.querySelector('.se-toolbar');
    assert.equal(root.className, 'se-editor-root se-editor-root--readonly');
    assert.equal(toolbar.hidden, true);
    assert.equal(tiptap(container).isEditable, false);
    await rerender(h(SmoothEditor, { readOnly: false }));
    assert.equal(root.className, 'se-editor-root');
    assert.equal(toolbar.hidden, false);
    assert.equal(tiptap(container).isEditable, true);
  } finally {
    await unmount();
  }
});

test('blocks: loaded at mount; a later value only narrows the toolbar (an equal new array changes nothing)', { skip }, async () => {
  const { container, rerender, unmount } = await render(h(SmoothEditor, { blocks: ['badge', 'table'] }));
  try {
    const shown = () => [...container.querySelectorAll('[data-se-dialog]')].map((b) => b.dataset.seDialog).sort();
    assert.deepEqual(shown(), ['badge', 'link', 'table']);
    const toolbar = container.querySelector('.se-toolbar');
    const first = toolbar.firstElementChild;
    await rerender(h(SmoothEditor, { blocks: ['badge', 'table'] }));
    assert.equal(toolbar.firstElementChild, first, 'not re-rendered');
    await rerender(h(SmoothEditor, { blocks: ['badge'] }));
    assert.deepEqual(shown(), ['badge', 'link']);
    await rerender(h(SmoothEditor, { blocks: ['badge', 'slider'] }));
    assert.deepEqual(shown(), ['badge', 'link'], 'slider was not loaded');
  } finally {
    await unmount();
  }
});

test('minHeight and theme: --se-min-height and the --se-* variables on the wrapper, live; unsafe values are left out', { skip }, async () => {
  const { container, rerender, unmount } = await render(
    h(SmoothEditor, { minHeight: 320, theme: { accent: '#123456', radius: 'x;y' }, style: { color: 'red' } }),
  );
  try {
    const root = container.firstElementChild;
    const frame = container.querySelector('.se-editor');
    assert.equal(root.style.getPropertyValue('--se-min-height'), '320px');
    assert.equal(root.style.getPropertyValue('--se-accent'), '#123456');
    assert.equal(root.style.getPropertyValue('--se-radius'), '');
    assert.equal(root.style.color, 'red');
    assert.equal(frame.style.getPropertyValue('--se-min-height'), '320px', 'the core sets the built-in frame too');
    assert.equal(frame.style.getPropertyValue('--se-accent'), '#123456');
    await rerender(h(SmoothEditor, { minHeight: ' 20em ', theme: { accent: '#654321' } }));
    assert.equal(root.style.getPropertyValue('--se-min-height'), '20em');
    assert.equal(root.style.getPropertyValue('--se-accent'), '#654321');
    assert.equal(root.style.color, '');
    await rerender(h(SmoothEditor, { minHeight: '1px;color:red' }));
    assert.equal(root.style.getPropertyValue('--se-min-height'), '');
    assert.equal(root.style.getPropertyValue('--se-accent'), '');
  } finally {
    await unmount();
  }
});

/** A React toolbar in adopt mode: static markup with data-se-* attributes; `after` renders it after the editor. */
function Adopted({ after = false, theme = null, handle, onToolbar }) {
  const toolbar = useRef(null);
  const bar = h(
    'div',
    {
      key: 'bar',
      className: 'se-toolbar',
      ref: (el) => {
        toolbar.current = el;
        if (el) onToolbar?.();
      },
    },
    h('button', { type: 'button', 'data-se-cmd': 'bold', 'data-se-active': 'bold' }, 'B'),
    h('button', { type: 'button', 'data-se-cmd': 'unlink', 'data-se-when': 'link' }, 'Unlink'),
  );
  const editor = h(SmoothEditor, { key: 'editor', ref: handle, toolbar, theme, defaultValue: '<p><strong>a</strong> b</p>' });
  return h(Fragment, null, ...(after ? [editor, bar] : [bar, editor]));
}

for (const after of [false, true]) {
  test(`toolbar={ref} adopts a React toolbar rendered ${after ? 'after' : 'before'} the editor; the theme reaches the wrapper`, { skip }, async () => {
    const handle = createRef();
    let early = null;
    const onToolbar = () => {
      early ??= handle.current?.getHtml();
    };
    const { container, unmount } = await render(h(Adopted, { after, handle, onToolbar, theme: { accent: '#123456' } }));
    try {
      assert.equal(container.querySelector('.se-editor'), null, 'no built-in frame');
      assert.equal(container.querySelectorAll('.se-toolbar').length, 1, 'no built-in toolbar');
      const bold = container.querySelector('[data-se-cmd="bold"]');
      const ed = tiptap(container);
      await act(async () => ed.commands.setTextSelection(2));
      assert.equal(bold.getAttribute('aria-pressed'), 'true');
      await act(async () => ed.commands.setTextSelection(5));
      assert.equal(bold.getAttribute('aria-pressed'), 'false');
      await act(async () => bold.dispatchEvent(new window.MouseEvent('click', { bubbles: true })));
      assert.equal(ed.isActive('bold'), true, 'the button runs its command');
      assert.equal(container.querySelector('.se-editor-root').style.getPropertyValue('--se-accent'), '#123456');
      // Rendered after the editor, the toolbar's ref attaches after the editor's layout effects: the editor starts once
      // the commit is done, so the handle (already attached) gives '' when the toolbar attaches.
      if (after) assert.equal(early, '');
    } finally {
      await unmount();
    }
  });
}

test('toolbar={false}: no toolbar and no frame; the surface is in the mount element', { skip }, async () => {
  const { container, unmount } = await render(h(SmoothEditor, { toolbar: false, defaultValue: '<p>a</p>' }));
  try {
    assert.equal(container.querySelector('.se-toolbar'), null);
    assert.equal(container.querySelector('.se-editor'), null);
    assert.equal(container.querySelector('.ProseMirror').parentElement.className, 'se-editor-root__mount');
  } finally {
    await unmount();
  }
});

/** Renders `element` and gives the errors React reports as uncaught (no error boundary). */
async function renderErrors(element) {
  const errors = [];
  const container = document.createElement('div');
  const root = createRoot(container, { onUncaughtError: (error) => errors.push(error) });
  try {
    await act(async () => root.render(element));
  } catch (error) {
    errors.push(error); // act() may rethrow it instead
  }
  await act(async () => root.unmount());
  return errors;
}

test('toolbar={ref} with a ref still empty after the commit: a clear error (thrown while rendering)', { skip }, async () => {
  const errors = await renderErrors(h(SmoothEditor, { toolbar: { current: null } }));
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /toolbar ref is empty/);
});

test('toolbar: an element or a callback ref is a clear error that names the expected shape', { skip }, async () => {
  for (const toolbar of [document.createElement('div'), () => {}, 'none']) {
    const errors = await renderErrors(h(SmoothEditor, { toolbar }));
    assert.equal(errors.length, 1, String(toolbar));
    assert.match(errors[0].message, /a ref object \(\{ current: HTMLElement \}\)/);
  }
});

test('onOpenDialog: given at mount, each call goes to the latest prop; not given at mount, the built-in dialogs open', { skip }, async () => {
  const handle = createRef();
  const seen = [];
  const take = (tag) => (type, attrs, ctx) => {
    seen.push(`${tag} ${type}`);
    ctx.cancel();
    return true;
  };
  const dialogs = () => document.querySelectorAll('.se-dialog-backdrop').length;
  const { rerender, unmount } = await render(h(SmoothEditor, { ref: handle, onOpenDialog: take('first') }));
  try {
    await act(async () => handle.current.openDialog('link'));
    await rerender(h(SmoothEditor, { ref: handle, onOpenDialog: take('second') }));
    await act(async () => handle.current.openDialog('badge'));
    assert.deepEqual(seen, ['first link', 'second badge']);
    assert.equal(dialogs(), 0);
    // Removed later: the proxy returns nothing, so the built-in dialog opens.
    await rerender(h(SmoothEditor, { ref: handle }));
    await act(async () => handle.current.openDialog('badge'));
    assert.equal(dialogs(), 1);
  } finally {
    await unmount();
  }
  assert.equal(dialogs(), 0, 'unmount closed the dialog');

  const late = await render(h(SmoothEditor, { ref: handle }));
  try {
    await late.rerender(h(SmoothEditor, { ref: handle, onOpenDialog: take('late') }));
    await act(async () => handle.current.openDialog('badge'));
    assert.deepEqual(seen, ['first link', 'second badge'], 'a function given after mount is not used');
    assert.equal(dialogs(), 1);
  } finally {
    await late.unmount();
  }
  assert.equal(dialogs(), 0);
});

test('the ref handle: getHtml, focus, run and openDialog while mounted; no-ops after unmount', { skip }, async () => {
  const ref = createRef();
  const { container, unmount } = await render(h(SmoothEditor, { ref, defaultValue: '<p>a</p>' }));
  const handle = ref.current;
  assert.deepEqual(Object.keys(handle).sort(), ['focus', 'getHtml', 'openDialog', 'run']);
  try {
    assert.equal(handle.getHtml(), '<p>a</p>');
    await act(async () => handle.focus());
    await wait(20); // ProseMirror focuses on the next frame
    assert.equal(document.activeElement, container.querySelector('.ProseMirror'));
    await act(async () => tiptap(container).commands.selectAll());
    assert.equal(handle.run('bold'), true);
    assert.equal(handle.getHtml(), '<p><strong>a</strong></p>');
    assert.equal(handle.run('nope'), false);
    assert.equal(handle.openDialog('nope'), false);
  } finally {
    await unmount();
  }
  assert.equal(ref.current, null);
  assert.equal(handle.getHtml(), '');
  assert.equal(handle.run('bold'), false);
  assert.equal(handle.openDialog('link'), false);
  assert.doesNotThrow(() => handle.focus());
});

test('unmount: the frame goes, an open dialog closes, a change still inside the delay reaches onDirty and onChange', { skip }, async () => {
  const ref = createRef();
  const changes = [];
  const { container, unmount } = await render(
    h(SmoothEditor, {
      ref,
      defaultValue: '<p>a</p>',
      changeDelay: 10_000,
      onDirty: () => changes.push('dirty'),
      onChange: (html) => changes.push(html),
    }),
  );
  const mount = container.querySelector('.se-editor-root__mount');
  type(container, 'b');
  await act(async () => ref.current.openDialog('badge'));
  assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 1);
  await unmount();
  assert.deepEqual(changes, ['dirty', '<p>ab</p>']);
  assert.equal(mount.children.length, 0, 'the frame was removed');
  assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 0);
});

test('StrictMode: the second mount keeps the content; no onChange for the double mount', { skip }, async () => {
  const changes = [];
  const ref = createRef();
  const { unmount } = await render(
    h(StrictMode, null, h(SmoothEditor, { ref, value: 'raw text', onChange: (html) => changes.push(html) })),
  );
  try {
    assert.equal(ref.current.getHtml(), '<p>raw text</p>');
    await wait();
    assert.deepEqual(changes, []);
  } finally {
    await unmount();
  }
});

test('<Activity> hidden destroys the editor (a pending change reaches onChange); shown again, it has the last HTML', { skip }, async () => {
  const changes = [];
  const ref = createRef();
  const editor = (mode) =>
    h(Activity, { mode }, h(SmoothEditor, { ref, defaultValue: '<p>a</p>', changeDelay: 10_000, onChange: (html) => changes.push(html) }));
  const { container, rerender, unmount } = await render(editor('visible'));
  try {
    type(container, 'b');
    await rerender(editor('hidden'));
    assert.deepEqual(changes, ['<p>ab</p>']);
    assert.equal(container.querySelector('.ProseMirror'), null, 'destroyed while hidden');
    await rerender(editor('visible'));
    assert.equal(container.querySelectorAll('.ProseMirror').length, 1);
    assert.equal(ref.current.getHtml(), '<p>ab</p>', 'not the defaultValue');
    await wait();
    assert.deepEqual(changes, ['<p>ab</p>']);
  } finally {
    await unmount();
  }
});

test('an onChange that throws when the editor goes: the editor and its dialog are gone anyway', { skip }, async () => {
  const ref = createRef();
  let fail = false;
  const errors = [];
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container, { onUncaughtError: (error) => errors.push(error) });
  await act(async () =>
    root.render(
      h(SmoothEditor, {
        ref,
        defaultValue: '<p>a</p>',
        changeDelay: 10_000,
        onChange: () => {
          if (fail) throw new Error('parent onChange failed');
        },
      }),
    ),
  );
  const mount = container.querySelector('.se-editor-root__mount');
  type(container, 'b');
  await act(async () => ref.current.openDialog('badge'));
  fail = true;
  try {
    await act(async () => root.unmount());
  } catch (error) {
    errors.push(error); // act() may rethrow it instead
  }
  container.remove();
  assert.match(errors.map((e) => e.message).join(), /parent onChange failed/);
  assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 0, 'the dialog closed');
  assert.equal(mount.children.length, 0, 'the frame was removed');
  // The core released the mount element: another editor can start in it.
  const { createEditor } = await import('@hnanh90/smooth-editor');
  createEditor(mount).destroy();
});

test('a restart loads the first block set again (no content dropped), narrowed to the current blocks', { skip }, async () => {
  const changes = [];
  const ref = createRef();
  const html = '<p>a</p><table class="se-table"><tbody><tr><td><p>x</p></td></tr></tbody></table>';
  const editor = (mode, blocks) => h(Activity, { mode }, h(SmoothEditor, { ref, defaultValue: html, blocks, onChange: (x) => changes.push(x) }));
  const { container, rerender, unmount } = await render(editor('visible', ['table', 'badge']));
  const shown = () => [...container.querySelectorAll('[data-se-dialog]')].map((b) => b.dataset.seDialog).sort();
  try {
    const before = ref.current.getHtml();
    assert.match(before, /<table/);
    await rerender(editor('visible', ['badge']));
    await rerender(editor('hidden', ['badge']));
    await rerender(editor('visible', ['badge']));
    assert.equal(ref.current.getHtml(), before, 'the table is kept');
    assert.deepEqual(shown(), ['badge', 'link'], 'the toolbar shows the current blocks');
    assert.equal(ref.current.run('addRow'), false, 'table commands stay off');
    // Widened back: still only what was loaded at the first start.
    await rerender(editor('visible', ['table', 'badge', 'slider']));
    assert.deepEqual(shown(), ['badge', 'link', 'table']);
    await wait();
    assert.deepEqual(changes, []);
  } finally {
    await unmount();
  }
});

test('a restart keeps the first toolbar and whether onOpenDialog was given', { skip }, async () => {
  const handle = createRef();
  const seen = [];
  const take = (type, attrs, ctx) => {
    seen.push(type);
    ctx.cancel();
    return true;
  };
  const editor = (mode, props) => h(Activity, { mode }, h(SmoothEditor, { ref: handle, ...props }));
  const { container, rerender, unmount } = await render(editor('visible', {}));
  try {
    await rerender(editor('visible', { toolbar: false, onOpenDialog: take }));
    await rerender(editor('hidden', { toolbar: false, onOpenDialog: take }));
    await rerender(editor('visible', { toolbar: false, onOpenDialog: take }));
    assert.equal(container.querySelectorAll('.se-editor > .se-toolbar').length, 1, 'still the built-in toolbar');
    await act(async () => handle.current.openDialog('badge'));
    assert.deepEqual(seen, [], 'onOpenDialog was not given at the first start');
    assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 1);
  } finally {
    await unmount();
  }
  assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 0);
});

for (const after of [false, true]) {
  test(`Suspense: a re-suspended boundary destroys the editor and its reveal starts it again (toolbar ${after ? 'after' : 'before'} it)`, { skip }, async () => {
    let promise = null;
    function Gate() {
      if (promise) use(promise);
      return null;
    }
    const handle = createRef();
    const app = (n) => h(Suspense, { fallback: h('p', null, 'loading') }, h(Adopted, { after, handle }), h(Gate, { n }));
    const { container, rerender, unmount } = await render(app(0));
    try {
      assert.equal(container.querySelectorAll('.ProseMirror').length, 1);
      let resolve;
      promise = new Promise((r) => {
        resolve = r;
      });
      await rerender(app(1));
      assert.equal(container.querySelectorAll('.ProseMirror').length, 0, 'destroyed while suspended');
      const pending = promise;
      promise = null;
      resolve();
      await act(async () => {
        await pending;
      });
      await rerender(app(2));
      assert.equal(container.querySelectorAll('.ProseMirror').length, 1, 'started again');
      assert.equal(handle.current.getHtml(), '<p><strong>a</strong> b</p>');
      const ed = tiptap(container);
      await act(async () => ed.commands.setTextSelection(2));
      assert.equal(container.querySelector('[data-se-cmd="bold"]').getAttribute('aria-pressed'), 'true', 'the toolbar is adopted');
    } finally {
      await unmount();
    }
  });
}

test('StrictMode with an adopted toolbar after the editor: one editor, the toolbar adopted', { skip }, async () => {
  const { container, unmount } = await render(h(StrictMode, null, h(Adopted, { after: true })));
  try {
    assert.equal(container.querySelectorAll('.ProseMirror').length, 1);
    const ed = tiptap(container);
    await act(async () => ed.commands.setTextSelection(2));
    assert.equal(container.querySelector('[data-se-cmd="bold"]').getAttribute('aria-pressed'), 'true');
  } finally {
    await unmount();
  }
});

test('server rendering without a DOM: the two empty divs, the classes and the style (child process)', { skip }, () => {
  const code = `
    import { createElement } from 'react';
    import { renderToString } from 'react-dom/server';
    import { SmoothEditor } from '@hnanh90/smooth-editor-react';
    const html = renderToString(createElement(SmoothEditor, {
      id: 'body', className: 'mine', value: '<p>x</p>', readOnly: true, minHeight: 320,
      theme: { accent: '#123456' }, onChange() {},
    }));
    console.log(JSON.stringify({ html, document: typeof document, window: typeof window }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: fileURLToPath(pkg), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const out = JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.equal(out.document, 'undefined');
  assert.equal(out.window, 'undefined');
  assert.equal(
    out.html,
    '<div id="body" class="se-editor-root se-editor-root--readonly mine" style="--se-min-height:320px;--se-accent:#123456">' +
      '<div class="se-editor-root__mount"></div></div>',
  );
});

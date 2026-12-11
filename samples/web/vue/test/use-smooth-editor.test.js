// The escape-hatch composable (src/escape-hatch/useSmoothEditor.ts, loaded through Node's type stripping) in
// runtime-compiled components over @hnanh90/smooth-editor: the echo guard, live options, destroy, KeepAlive and
// onOpenDialog with the built-in dialogs as the fallback.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp, nextTick, ref, watch } from 'vue';

const dist = new URL('../../../../packages/core/dist/', import.meta.url);
const skip = existsSync(fileURLToPath(new URL('index.js', dist))) ? false : 'packages/core/dist is missing: run `npm run build` first';
const { useSmoothEditor } = skip ? {} : await import('../src/escape-hatch/useSmoothEditor.ts');
const { locales } = skip ? {} : await import('@hnanh90/smooth-editor');

const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
/** The Tiptap editor inside a root (tests only). */
const tiptap = (root) => root.querySelector('.ProseMirror').editor;
function type(root, text) {
  const ed = tiptap(root);
  ed.commands.insertContentAt(ed.state.doc.content.size - 1, text);
}

/**
 * Mounts a component that calls useSmoothEditor({ root, model, ...use(state) }) and renders `template` (which must
 * have ref="root"). `state` is handed to the template and to `use`. Returns { app, container, state, writes, unmount }.
 */
function mountEditor({ html = '<p>a</p>', template = '<div ref="root" />', use = () => ({}), parent } = {}) {
  const model = ref(html);
  const writes = [];
  watch(model, (v) => writes.push(v), { flush: 'sync' });
  const state = { model, handle: null };
  const Editor = {
    template,
    setup() {
      const root = ref(null);
      const extra = use(state);
      state.handle = useSmoothEditor({ root, model, ...extra });
      return { root, ...extra, ...state };
    },
  };
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(parent ? parent(Editor, state) : Editor);
  app.config.warnHandler = (msg) => {
    throw new Error(`Vue warning: ${msg}`);
  };
  app.mount(container);
  return {
    app,
    container,
    state,
    writes,
    unmount() {
      app.unmount();
      container.remove();
    },
  };
}

test('echo guard: the model gets each change once, its echo keeps the document; a new value replaces it silently', { skip }, async () => {
  const { container, state, writes, unmount } = mountEditor({ use: () => ({ options: () => ({ changeDelay: 0 }) }) });
  try {
    const editor = state.handle.editor.value;
    assert.equal(editor.getHtml(), '<p>a</p>');
    type(container, 'b');
    const doc = tiptap(container).state.doc;
    await sleep();
    assert.deepEqual(writes, ['<p>ab</p>']);
    await nextTick(); // the model watch runs: an echo
    assert.equal(tiptap(container).state.doc, doc, 'the echo did not replace the content');
    state.model.value = '<h2>New</h2>';
    await nextTick();
    assert.equal(editor.getHtml(), '<h2>New</h2>');
    await sleep(5);
    assert.deepEqual(writes, ['<p>ab</p>', '<h2>New</h2>'], 'no write-back for a model change');
  } finally {
    unmount();
  }
});

test('live options: labels (locale) relabel the toolbar, readOnly toggles editing', { skip }, async () => {
  const locale = ref('en');
  const readOnly = ref(false);
  const { container, unmount } = mountEditor({ use: () => ({ options: () => ({ labels: locale.value, readOnly: readOnly.value }) }) });
  try {
    const title = () => container.querySelector('[data-se-cmd="bold"]').getAttribute('title');
    assert.equal(title(), locales.en.bold);
    locale.value = 'vi';
    await nextTick();
    assert.equal(title(), locales.vi.bold);
    readOnly.value = true;
    await nextTick();
    assert.equal(tiptap(container).isEditable, false);
    readOnly.value = false;
    await nextTick();
    assert.equal(tiptap(container).isEditable, true);
  } finally {
    unmount();
  }
});

test('outputMode and theme: the model follows once with the re-serialized HTML', { skip }, async () => {
  const mode = ref('classes');
  const theme = ref(null);
  const { writes, unmount } = mountEditor({
    html: '<p><a href="https://example.com/">x</a></p>',
    use: () => ({ options: () => ({ outputMode: mode.value, theme: theme.value }) }),
  });
  try {
    mode.value = 'inline';
    await nextTick();
    assert.equal(writes.length, 1);
    assert.match(writes[0], /style="/);
    theme.value = { radius: '9px' };
    await nextTick();
    assert.equal(writes.length, 1, 'a theme value the HTML does not use: no write');
    theme.value = { accent: '#123456' };
    await nextTick();
    assert.equal(writes.length, 2);
    assert.match(writes[1], /#123456/);
  } finally {
    unmount();
  }
});

test('unmount: a pending edit reaches the model, then the editor is destroyed', { skip }, async () => {
  const { container, state, writes, app } = mountEditor({ use: () => ({ options: () => ({ changeDelay: 10000 }) }) });
  const editor = state.handle.editor.value;
  type(container, 'Z');
  app.unmount();
  assert.deepEqual(writes, ['<p>aZ</p>']);
  assert.equal(state.handle.editor.value, null);
  assert.equal(editor.getHtml(), '', 'destroyed');
  assert.equal(container.querySelector('.se-editor'), null);
  container.remove();
});

test('<KeepAlive>: the editor survives deactivation with the same surface and its undo history', { skip }, async () => {
  const show = ref(true);
  const { container, state, unmount } = mountEditor({
    parent: (Editor) => ({ components: { Editor }, setup: () => ({ show }), template: '<KeepAlive><Editor v-if="show" /></KeepAlive>' }),
  });
  try {
    const surface = container.querySelector('.ProseMirror');
    type(container, 'K');
    show.value = false;
    await nextTick();
    await sleep();
    assert.equal(container.querySelector('.ProseMirror'), null, 'deactivated');
    show.value = true;
    await nextTick();
    assert.equal(container.querySelector('.ProseMirror'), surface, 'the same surface');
    assert.equal(state.handle.editor.value.getHtml(), '<p>aK</p>');
    assert.equal(tiptap(container).can().undo(), true, 'undo history kept');
  } finally {
    unmount();
  }
});

test('adopt mode: a toolbar rendered by Vue is wired, and its active states follow the selection', { skip }, async () => {
  const { container, unmount } = mountEditor({
    template: `<div><div ref="toolbar"><button type="button" data-se-cmd="bold" data-se-active="bold" :title="label">B</button></div>
               <div ref="root" /></div>`,
    use: () => {
      const toolbar = ref(null);
      return { toolbar, label: 'Bold' };
    },
  });
  try {
    const button = container.querySelector('[data-se-cmd="bold"]');
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.equal(container.querySelector('.se-toolbar'), null, 'no built-in toolbar');
    tiptap(container).commands.selectAll();
    button.click();
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    assert.ok(button.classList.contains('is-active'));
  } finally {
    unmount();
  }
});

test("onOpenDialog: the app's link dialog applies through ctx; other types open the built-in dialog in the container", { skip }, async () => {
  const contexts = [];
  const { container, state, writes, unmount } = mountEditor({
    template: '<div><div ref="root" /><div ref="dialogs" class="dialogs" /></div>',
    use: () => {
      const dialogs = ref(null);
      return {
        dialogs,
        options: () => ({ changeDelay: 0, labels: 'vi', dialogContainer: dialogs.value }),
        onOpenDialog: (type, attrs, ctx) => {
          if (type !== 'link') return false;
          contexts.push({ attrs, ctx });
          return true;
        },
      };
    },
  });
  try {
    const editor = state.handle.editor.value;
    tiptap(container).commands.selectAll();
    assert.equal(editor.openDialog('link'), true);
    assert.equal(contexts.length, 1);
    assert.deepEqual(contexts[0].attrs, { href: '' });
    assert.equal(contexts[0].ctx.apply({ href: 'https://example.com/' }), true);
    await sleep();
    assert.deepEqual(writes, ['<p><a rel="noopener noreferrer" href="https://example.com/">a</a></p>']);

    assert.equal(editor.openDialog('badge'), true);
    assert.equal(contexts.length, 1, 'the handler declined: built-in');
    const backdrop = container.querySelector('.dialogs > .se-dialog-backdrop');
    assert.ok(backdrop, 'mounted in the dialogContainer');
    assert.equal(backdrop.querySelector('.se-dialog__title').textContent, locales.vi.badge);
    state.model.value = '<p>reset</p>';
    await nextTick();
    assert.equal(container.querySelector('.se-dialog-backdrop'), null, 'setHtml closed the dialog');
  } finally {
    unmount();
  }
});

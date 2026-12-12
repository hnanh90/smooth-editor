// React 19's direct use of <smooth-editor> (@hnanh90/smooth-editor/element, built in packages/core/dist), as the README's React
// section describes it: with the element registered before the first render, React sets objects and functions as properties
// and passes the element's own input/change CustomEvents to onInput/onChange. Registering it after the render loses
// them (checked in a child process, where the element is not defined yet).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { act, createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

const pkg = fileURLToPath(new URL('../', import.meta.url));
const dist = new URL('../../core/dist/', import.meta.url);
const skip = existsSync(fileURLToPath(new URL('element.js', dist))) ? false : 'packages/core/dist is missing: run `npm run build` first';
// As the README says: registered at the top of the client module, before the first render.
if (!skip) await import('@hnanh90/smooth-editor/element');

const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const wait = (ms = 5) => act(() => sleep(ms));
/** The Tiptap editor inside an element (tests only). */
const tiptap = (el) => el.querySelector('.ProseMirror').editor;
function type(el, text) {
  const ed = tiptap(el);
  ed.commands.insertContentAt(ed.state.doc.content.size - 1, text);
}

async function render(element) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return {
    el: container.querySelector('smooth-editor'),
    async rerender(next) {
      await act(async () => root.render(next));
    },
    async unmount() {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

test('registered before the render: objects, functions, arrays and booleans are set as properties', { skip }, async () => {
  const theme = { accent: '#123456' };
  const upload = async () => null;
  const { el, unmount } = await render(
    h('smooth-editor', { value: '<p>a</p>', theme, uploadImage: upload, blocks: ['badge'], readOnly: true, locale: 'vi' }),
  );
  try {
    assert.equal(el.theme, theme);
    assert.equal(el.uploadImage, upload);
    assert.equal(el.readOnly, true);
    assert.equal(el.hasAttribute('theme'), false);
    assert.equal(el.hasAttribute('uploadImage'), false);
    assert.equal(el.blocks, 'badge');
    assert.equal(el.value, '<p>a</p>');
    assert.equal(el.querySelectorAll('.se-editor').length, 1);
  } finally {
    await unmount();
  }
});

test('onInput and onChange receive the element CustomEvents; a re-render keeps the content, a new value replaces it', { skip }, async () => {
  const inputs = [];
  const changes = [];
  let setHtml = null;
  function App() {
    const [html, set] = useState('<p>a</p>');
    setHtml = set;
    return h('smooth-editor', {
      value: html,
      changeDelay: 0,
      onInput: (e) => {
        inputs.push([e.nativeEvent instanceof CustomEvent, e.target.value, e.nativeEvent.detail.html]);
        set(e.target.value);
      },
      onChange: (e) => changes.push([e.type, e.nativeEvent instanceof CustomEvent, e.nativeEvent.detail.html]),
    });
  }
  const { el, rerender, unmount } = await render(h(App));
  const ed = tiptap(el);
  const focusEvent = (name) => act(async () => ed.emit(name, { editor: ed, event: new window.FocusEvent(name), transaction: ed.state.tr }));
  try {
    await focusEvent('focus');
    type(el, 'b');
    await wait();
    assert.deepEqual(inputs, [[true, '<p>ab</p>', '<p>ab</p>']]);
    const doc = tiptap(el).state.doc;
    await rerender(h(App));
    assert.equal(tiptap(el).state.doc, doc, 'the state echo kept the document');
    await focusEvent('blur'); // change: on blur, after edits since focus
    assert.deepEqual(changes, [['change', true, '<p>ab</p>']]);
    await act(async () => setHtml('<h2>New</h2>'));
    assert.equal(el.value, '<h2>New</h2>');
    await wait();
    assert.equal(inputs.length, 1, 'setting value fires no event');
  } finally {
    await unmount();
  }
});

test('server rendering: the value as an escaped attribute (the default value), objects and functions left out', { skip }, () => {
  const html = renderToString(
    h('smooth-editor', { name: 'body', value: '<p>Hello "you"</p>', locale: 'vi', theme: { accent: '#123456' }, uploadImage() {}, onInput() {} }),
  );
  assert.equal(html, '<smooth-editor name="body" value="&lt;p&gt;Hello &quot;you&quot;&lt;/p&gt;" locale="vi"></smooth-editor>');
});

test('registered after the render: an object becomes the attribute "[object Object]" and a function is lost (child process)', { skip }, () => {
  const setup = new URL('./setup.js', import.meta.url).href;
  const code = `
    import { act, createElement as h } from 'react';
    import { createRoot } from 'react-dom/client';
    const container = document.createElement('div');
    document.body.append(container);
    await act(async () => createRoot(container).render(
      h('smooth-editor', { value: '<p>a</p>', theme: { accent: '#123456' }, uploadImage: async () => null }),
    ));
    await import('@hnanh90/smooth-editor/element');
    const el = container.querySelector('smooth-editor');
    console.log(JSON.stringify({
      defined: !!customElements.get('smooth-editor'),
      themeAttribute: el.getAttribute('theme'),
      theme: el.theme,
      uploadImage: el.uploadImage,
      value: el.value,
    }));
  `;
  const result = spawnSync(process.execPath, ['--import', setup, '--input-type=module', '-e', code], { cwd: pkg, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const out = JSON.parse(result.stdout.trim().split('\n').at(-1));
  assert.deepEqual(out, { defined: true, themeAttribute: '[object Object]', theme: null, uploadImage: null, value: '<p>a</p>' });
});

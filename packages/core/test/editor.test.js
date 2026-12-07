import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { createEditor, locales } from '../src/index.js';
import { formatLabel } from '../src/labels.js';
import { FIXTURES } from './fixtures.js';

/** The Tiptap editor behind a root (tests only). */
const tiptap = (root) => root.querySelector('.ProseMirror').editor;
const frame = () => new Promise((resolve) => setTimeout(resolve, 40));

/** Creates an editor on a root attached to the document; `fn(editor, root)`; then destroys it. */
async function withEditor(options, fn) {
  const root = document.createElement('div');
  document.body.append(root);
  const editor = createEditor(root, options);
  try {
    await fn(editor, root);
  } finally {
    editor.destroy();
    root.remove();
    for (const b of document.querySelectorAll('.se-dialog-backdrop')) b.remove();
  }
}

/** onOpenDialog that records every context and handles the dialog. */
function recorder(result = true) {
  const calls = [];
  const handler = (type, attrs, ctx) => {
    calls.push({ type, attrs, ctx });
    return result;
  };
  return { calls, handler, get ctx() {
    return calls.at(-1)?.ctx;
  } };
}

// --- DOM per toolbar mode -------------------------------------------------------------------------------

test("'builtin' renders a frame with the toolbar and the host", async () => {
  await withEditor({ minHeight: '300px' }, (editor, root) => {
    assert.equal(root.children.length, 1);
    const f = root.firstElementChild;
    assert.equal(f.className, 'se-editor');
    assert.equal(f.style.getPropertyValue('--se-min-height'), '300px');
    const [toolbar, host] = f.children;
    assert.equal(f.children.length, 2);
    assert.equal(toolbar.className, 'se-toolbar');
    assert.equal(toolbar.getAttribute('role'), 'toolbar');
    assert.equal(toolbar.getAttribute('aria-label'), 'Formatting');
    assert.equal(host.className, 'se-editor__host');
    assert.equal(host.children.length, 1);
    assert.ok(host.firstElementChild.classList.contains('se-editor__surface'));
    assert.ok(host.firstElementChild.classList.contains('se-content'));
  });
  await withEditor({}, (editor, root) => {
    assert.equal(root.firstElementChild.style.getPropertyValue('--se-min-height'), '');
  });
});

test('an adopted toolbar is wired but the core renders only the surface', async () => {
  const toolbar = document.createElement('div');
  toolbar.innerHTML = '<button type="button" data-se-cmd="bold" data-se-active="bold">B</button>';
  await withEditor({ toolbar }, (editor, root) => {
    assert.equal(root.children.length, 1);
    assert.ok(root.firstElementChild.classList.contains('ProseMirror'));
    assert.equal(toolbar.children.length, 1);
    assert.equal(toolbar.firstElementChild.getAttribute('aria-pressed'), 'false');
  });
});

test('toolbar: false renders only the surface', async () => {
  await withEditor({ toolbar: false }, (editor, root) => {
    assert.equal(root.children.length, 1);
    assert.ok(root.firstElementChild.classList.contains('ProseMirror'));
    assert.equal(root.querySelector('.se-toolbar'), null);
  });
});

// --- Theme on the built-in frame ------------------------------------------------------------------------

const THEME = { accent: '#e11d48', radius: 'x; y', variants: { info: { bg: '#fff' }, Bad: { bg: '#000' } } };

test("'builtin': the theme option becomes --se-* variables on the frame; setOptions replaces them", async () => {
  await withEditor({ theme: THEME, minHeight: 200 }, (editor, root) => {
    const f = root.querySelector('.se-editor');
    assert.equal(f.style.getPropertyValue('--se-accent'), '#e11d48');
    assert.equal(f.style.getPropertyValue('--se-info-bg'), '#fff');
    assert.equal(f.style.getPropertyValue('--se-radius'), '', 'unsafe values are not set');
    assert.equal(f.style.getPropertyValue('--se-Bad-bg'), '');
    editor.setOptions({ theme: { text: '#111' } });
    assert.equal(f.style.getPropertyValue('--se-accent'), '');
    assert.equal(f.style.getPropertyValue('--se-info-bg'), '');
    assert.equal(f.style.getPropertyValue('--se-text'), '#111');
    editor.setOptions({ theme: {} });
    assert.equal(f.style.getPropertyValue('--se-text'), '');
    assert.equal(f.style.getPropertyValue('--se-min-height'), '200px', 'other variables stay');
  });
});

test('adopt mode and toolbar: false never write a style on the host elements', async () => {
  const toolbar = document.createElement('div');
  await withEditor({ toolbar, theme: THEME }, (editor, root) => {
    editor.setOptions({ theme: { text: '#111' } });
    assert.equal(root.getAttribute('style'), null);
    assert.equal(toolbar.getAttribute('style'), null);
  });
  await withEditor({ toolbar: false, theme: THEME }, (editor, root) => {
    editor.setOptions({ theme: { text: '#111' } });
    assert.equal(root.getAttribute('style'), null);
    assert.equal(root.querySelector('[style*="--se-"]'), null);
  });
});

test('root must be an element; one live editor per root', () => {
  assert.throws(() => createEditor(null), TypeError);
  assert.throws(() => createEditor(document.createTextNode('x')), TypeError);
  const root = document.createElement('div');
  const first = createEditor(root, { toolbar: false });
  assert.throws(() => createEditor(root, { toolbar: false }), /already hosts an editor/);
  first.destroy();
  // StrictMode-style mount → destroy → mount on the same root.
  const second = createEditor(root, { toolbar: false, html: '<p>again</p>' });
  assert.equal(second.getHtml(), '<p>again</p>');
  second.destroy();
});

test('run(): false for unknown commands and for commands of blocks not loaded', async () => {
  await withEditor({ toolbar: false, blocks: [], html: '<p>hello</p>' }, (editor, root) => {
    assert.equal(editor.run('nope'), false);
    assert.equal(editor.run('constructor'), false);
    assert.equal(editor.run('table'), false);
    assert.equal(editor.run('callout', 'info'), false);
    assert.equal(editor.run('exitMedia'), false);
    tiptap(root).commands.setTextSelection({ from: 1, to: 6 });
    assert.equal(editor.run('bold'), true);
    assert.equal(editor.getHtml(), '<p><strong>hello</strong></p>');
  });
});

test('unknown block names are dropped', async () => {
  await withEditor({ toolbar: false, blocks: ['table', 'bogus', 'constructor'], html: FIXTURES.callout }, (editor) => {
    assert.doesNotMatch(editor.getHtml(), /se-callout/);
    assert.equal(editor.run('table'), false, 'tables are inserted through their dialog');
    assert.equal(editor.openDialog('table'), true);
    const backdrop = document.querySelector('.se-dialog-backdrop');
    assert.equal(backdrop.querySelector('.se-dialog__title').textContent, locales.en.table);
    [...backdrop.querySelectorAll('button')].find((b) => b.textContent === locales.en.insert).click();
    assert.match(editor.getHtml(), /se-table/);
  });
});

// --- onDirty / onChange ---------------------------------------------------------------------------------

test('onDirty and onChange fire once after changeDelay; blur flushes at once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  await withEditor(
    {
      toolbar: false,
      changeDelay: 500,
      onDirty: () => events.push('dirty'),
      onChange: (html) => events.push(html),
      onBlur: () => events.push('blur'),
    },
    (editor, root) => {
      const tt = tiptap(root);
      tt.commands.insertContent('a');
      tt.commands.insertContent('b');
      t.mock.timers.tick(499);
      assert.deepEqual(events, []);
      t.mock.timers.tick(1);
      assert.deepEqual(events, ['dirty', '<p>ab</p>']);
      t.mock.timers.tick(1000);
      assert.equal(events.length, 2);

      tt.commands.insertContent('c');
      root.querySelector('.ProseMirror').dispatchEvent(new FocusEvent('blur'));
      assert.deepEqual(events.slice(2), ['dirty', '<p>abc</p>', 'blur']);
      t.mock.timers.tick(1000);
      assert.equal(events.length, 5);
    },
  );
});

test('the default changeDelay is 300 ms; onChange is optional', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let dirty = 0;
  await withEditor({ toolbar: false, onDirty: () => dirty++ }, (editor, root) => {
    tiptap(root).commands.insertContent('a');
    t.mock.timers.tick(299);
    assert.equal(dirty, 0);
    t.mock.timers.tick(1);
    assert.equal(dirty, 1);
  });
});

test('setHtml emits nothing and cancels a pending notification', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  await withEditor({ toolbar: false, onDirty: () => events.push('dirty'), onChange: (h) => events.push(h) }, (editor, root) => {
    editor.setHtml('<p>one</p>');
    t.mock.timers.tick(1000);
    assert.deepEqual(events, []);
    tiptap(root).commands.insertContent('x');
    editor.setHtml('<p>two</p>');
    t.mock.timers.tick(1000);
    assert.deepEqual(events, []);
    assert.equal(editor.getHtml(), '<p>two</p>');
  });
});

test('no notification after destroy', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  const root = document.createElement('div');
  const editor = createEditor(root, { toolbar: false, onDirty: () => events.push('dirty') });
  tiptap(root).commands.insertContent('x');
  editor.destroy();
  t.mock.timers.tick(1000);
  assert.deepEqual(events, []);
});

test('outputMode and theme changes do not notify; getHtml reflects them', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  await withEditor({ toolbar: false, html: FIXTURES.callout, onDirty: () => events.push('dirty') }, (editor) => {
    editor.setOptions({ outputMode: 'inline', theme: { accent: '#ff0000' } });
    t.mock.timers.tick(1000);
    assert.deepEqual(events, []);
    assert.match(editor.getHtml(), /style="/);
    editor.setOptions({ outputMode: 'bogus' });
    assert.equal(editor.getHtml(), FIXTURES.callout);
  });
});

/** Counts the Tiptap serializations of an editor (getHTML calls on its Tiptap instance). */
function countSerializations(root) {
  const ed = tiptap(root);
  const original = ed.getHTML;
  const counter = { n: 0 };
  ed.getHTML = function (...args) {
    counter.n++;
    return original.apply(this, args);
  };
  return counter;
}

test('getHtml is cached: repeated reads serialize once, in both output modes', async () => {
  // Ends in a paragraph: after a callout, TrailingNode appends one on the next transaction (a new document).
  await withEditor({ toolbar: false, html: `${FIXTURES.callout}<p>end</p>` }, (editor, root) => {
    const count = countSerializations(root);
    const first = editor.getHtml();
    assert.equal(editor.getHtml(), first);
    assert.equal(editor.getHtml(), first);
    assert.equal(count.n, 1);
    editor.setOptions({ outputMode: 'inline' });
    const inline = editor.getHtml();
    assert.match(inline, /style="/);
    assert.equal(editor.getHtml(), inline);
    assert.equal(count.n, 2);
    // Options that do not change the HTML keep the cache.
    editor.setOptions({ placeholder: 'x', readOnly: true, labels: 'vi', changeDelay: 0 });
    assert.equal(editor.getHtml(), inline);
    assert.equal(count.n, 2);
  });
});

test('getHtml cache: an edit, setHtml, setOptions({ outputMode }) and setOptions({ theme }) invalidate it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await withEditor({ toolbar: false, html: '<p>a</p>' }, (editor, root) => {
    const count = countSerializations(root);
    assert.equal(editor.getHtml(), '<p>a</p>');
    tiptap(root).commands.insertContentAt(2, 'b');
    assert.equal(editor.getHtml(), '<p>ab</p>');
    assert.equal(count.n, 2);
    editor.setHtml('<p>c</p>');
    assert.equal(editor.getHtml(), '<p>c</p>');
    assert.equal(count.n, 3);
    editor.setOptions({ outputMode: 'inline' });
    assert.match(editor.getHtml(), /style="/);
    assert.equal(count.n, 4);
    editor.setOptions({ theme: { accent: '#ff0000' } });
    editor.getHtml();
    assert.equal(count.n, 5, 'a theme change serializes again');
    editor.setOptions({ outputMode: 'classes' });
    assert.equal(editor.getHtml(), '<p>c</p>');
    assert.equal(count.n, 6);
  });
});

test('getHtml cache: onChange and the getHtml call after it serialize once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const seen = [];
  await withEditor({ toolbar: false, html: '<p>a</p>', onChange: (html) => seen.push(html) }, (editor, root) => {
    const count = countSerializations(root);
    tiptap(root).commands.insertContentAt(2, 'b');
    t.mock.timers.tick(1000);
    assert.deepEqual(seen, ['<p>ab</p>']);
    assert.equal(editor.getHtml(), '<p>ab</p>');
    assert.equal(count.n, 1);
  });
});

test("getHtml returns '' after destroy, also when a value was cached", () => {
  const root = document.createElement('div');
  const editor = createEditor(root, { toolbar: false, html: '<p>a</p>' });
  assert.equal(editor.getHtml(), '<p>a</p>');
  editor.destroy();
  assert.equal(editor.getHtml(), '');
});

// --- Runtime options ------------------------------------------------------------------------------------

test('setOptions({ placeholder }) updates the empty paragraph', async () => {
  await withEditor({ toolbar: false, placeholder: 'Write…' }, (editor, root) => {
    const p = () => root.querySelector('p.is-editor-empty');
    assert.equal(p().getAttribute('data-placeholder'), 'Write…');
    editor.setOptions({ placeholder: 'X' });
    assert.equal(p().getAttribute('data-placeholder'), 'X');
    editor.setOptions({ labels: 'vi' }); // an unrelated change keeps it
    assert.equal(p().getAttribute('data-placeholder'), 'X');
  });
});

test('readOnly: no spurious notification, editable again afterwards', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  await withEditor({ toolbar: false, html: '<p>x</p>', onDirty: () => events.push('dirty') }, (editor, root) => {
    editor.setOptions({ readOnly: true });
    assert.equal(root.querySelector('.ProseMirror').getAttribute('contenteditable'), 'false');
    assert.equal(editor.run('bold'), false);
    editor.setOptions({ readOnly: false });
    assert.equal(root.querySelector('.ProseMirror').getAttribute('contenteditable'), 'true');
    t.mock.timers.tick(1000);
    assert.deepEqual(events, []);
  });
});

// TrailingNode appends an empty paragraph to the UI refresh transaction when the document ends in a block.
for (const [name, html] of [['table', FIXTURES.table], ['callout', FIXTURES.callout]]) {
  test(`setOptions notifies nothing and adds no undo step for a document ending in a ${name}`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const events = [];
    const options = { toolbar: false, html, onDirty: () => events.push('dirty'), onChange: () => events.push('change') };
    await withEditor(options, (editor, root) => {
      editor.setOptions({ readOnly: true });
      editor.setOptions({ readOnly: false });
      editor.setOptions({ labels: 'vi' });
      editor.setOptions({ placeholder: 'X' });
      assert.equal(root.querySelector('.ProseMirror').lastElementChild.localName, 'p'); // the trailing paragraph is there
      t.mock.timers.tick(1000);
      root.querySelector('.ProseMirror').dispatchEvent(new FocusEvent('blur'));
      assert.deepEqual(events, []);
      assert.equal(editor.getHtml(), html);
      assert.equal(editor.run('undo'), false); // the appended paragraph is not in the history
      assert.equal(editor.getHtml(), html);
    });
  });

  // Tiptap reports 'update' for the original transaction when only an appended one (TrailingNode) changed the doc.
  test(`focus and selection changes notify nothing for a document ending in a ${name}; a real edit still does`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const events = [];
    const options = { toolbar: false, html, onDirty: () => events.push('dirty'), onChange: (h) => events.push(h) };
    await withEditor(options, (editor, root) => {
      const surface = root.querySelector('.ProseMirror');
      const tt = tiptap(root);
      surface.dispatchEvent(new FocusEvent('focus'));
      tt.commands.setTextSelection(1);
      tt.commands.setTextSelection(tt.state.doc.content.size - 1);
      assert.equal(surface.lastElementChild.localName, 'p', 'the trailing paragraph was appended');
      t.mock.timers.tick(1000);
      surface.dispatchEvent(new FocusEvent('blur'));
      assert.deepEqual(events, []);
      assert.equal(editor.getHtml(), html);

      surface.dispatchEvent(new FocusEvent('focus'));
      tt.commands.insertContent('x'); // into the trailing paragraph
      t.mock.timers.tick(1000);
      assert.deepEqual(events, ['dirty', `${html}<p>x</p>`]);
      tt.commands.undo();
      t.mock.timers.tick(1000);
      assert.deepEqual(events.slice(2), ['dirty', html], 'undo is a change too');
    });
  });
}

test('setOptions with an unchanged readOnly does not dispatch a UI refresh', async () => {
  await withEditor({ toolbar: false, html: '<p>x</p>' }, (editor, root) => {
    let refreshes = 0;
    tiptap(root).on('transaction', ({ transaction }) => {
      if (transaction.getMeta('smooth:ui')) refreshes++;
    });
    editor.setOptions({ readOnly: false });
    assert.equal(refreshes, 0);
    editor.setOptions({ readOnly: true });
    editor.setOptions({ readOnly: true });
    assert.equal(refreshes, 1);
  });
});

test('setOptions accepts requireAltText, maxUploadBytes and uploadImage without a UI refresh or a notification', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  await withEditor({ toolbar: false, html: '<p>x</p>', onDirty: () => events.push('dirty') }, (editor, root) => {
    let refreshes = 0;
    tiptap(root).on('transaction', ({ transaction }) => {
      if (transaction.getMeta('smooth:ui')) refreshes++;
    });
    editor.setOptions({ requireAltText: false, maxUploadBytes: 1024, uploadImage: async () => '/a.png' });
    editor.setOptions({ requireAltText: null, maxUploadBytes: -1, uploadImage: 'nope' });
    t.mock.timers.tick(1000);
    assert.equal(refreshes, 0);
    assert.deepEqual(events, []);
    assert.equal(editor.getHtml(), '<p>x</p>');
  });
});

test("setOptions({ minHeight }): px numbers and CSS lengths on the frame; null and '' remove it; unsafe values are ignored", async () => {
  await withEditor({}, (editor, root) => {
    const min = () => root.querySelector('.se-editor').style.getPropertyValue('--se-min-height');
    editor.setOptions({ minHeight: '320px' });
    assert.equal(min(), '320px');
    editor.setOptions({ minHeight: 320.5 });
    assert.equal(min(), '320.5px');
    editor.setOptions({ minHeight: ' 20rem ' });
    assert.equal(min(), '20rem');
    for (const bad of ['1px;color:red', '{x}', 'a<b', NaN, Infinity, {}, true]) {
      editor.setOptions({ minHeight: bad });
      assert.equal(min(), '20rem', `ignored: ${String(bad)}`);
    }
    editor.setOptions({ minHeight: null });
    assert.equal(min(), '');
    editor.setOptions({ minHeight: '100px' });
    editor.setOptions({ minHeight: '' });
    assert.equal(min(), '');
    editor.setOptions({ minHeight: '100px' });
    editor.setOptions({ minHeight: '   ' });
    assert.equal(min(), '');
    editor.setOptions({ placeholder: 'x' }); // without the key nothing changes
    assert.equal(min(), '');
  });
  // The create option goes through the same rule.
  await withEditor({ minHeight: ' 12em ' }, (editor, root) => {
    assert.equal(root.querySelector('.se-editor').style.getPropertyValue('--se-min-height'), '12em');
  });
  await withEditor({ minHeight: '1px;color:red' }, (editor, root) => {
    assert.equal(root.querySelector('.se-editor').style.getPropertyValue('--se-min-height'), '');
  });
});

test('setOptions({ minHeight }) never writes on host elements in adopt mode or with toolbar: false', async () => {
  const toolbar = document.createElement('div');
  await withEditor({ toolbar, minHeight: '300px' }, (editor, root) => {
    editor.setOptions({ minHeight: '320px' });
    assert.equal(root.getAttribute('style'), null);
    assert.equal(toolbar.getAttribute('style'), null);
  });
  await withEditor({ toolbar: false, minHeight: '300px' }, (editor, root) => {
    editor.setOptions({ minHeight: '320px' });
    assert.equal(root.getAttribute('style'), null);
    assert.equal(root.querySelector('[style*="--se-"]'), null);
  });
});

test('setOptions({ changeDelay }) applies to the next edit; invalid values give 300 ms', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  await withEditor({ toolbar: false, changeDelay: 1000, onChange: (html) => events.push(html) }, (editor, root) => {
    const tt = tiptap(root);
    editor.setOptions({ changeDelay: 0 });
    tt.commands.insertContent('a');
    assert.deepEqual(events, []);
    t.mock.timers.tick(0);
    assert.deepEqual(events, ['<p>a</p>']);

    for (const bad of [-1, NaN, 'x', null, undefined]) {
      events.length = 0;
      editor.setOptions({ changeDelay: 0 });
      editor.setOptions({ changeDelay: bad });
      tt.commands.insertContent('b');
      t.mock.timers.tick(299);
      assert.deepEqual(events, [], `waits with ${String(bad)}`);
      t.mock.timers.tick(1);
      assert.equal(events.length, 1, `300 ms with ${String(bad)}`);
    }
  });
});

test('setOptions({ dialogContainer }) applies to the next dialog; null means document.body; an open dialog stays', async () => {
  const box = document.createElement('div');
  document.body.append(box);
  try {
    await withEditor({ toolbar: false, html: '<p>x</p>' }, (editor) => {
      editor.setOptions({ dialogContainer: box });
      assert.equal(editor.openDialog('link'), true);
      const first = document.querySelector('.se-dialog-backdrop');
      assert.equal(first.parentElement, box);
      editor.setOptions({ dialogContainer: null });
      assert.equal(first.parentElement, box, 'the open dialog does not move');
      assert.equal(editor.openDialog('badge'), true);
      const second = document.querySelector('.se-dialog-backdrop');
      assert.equal(second.parentElement, document.body);
      editor.setOptions({ dialogContainer: 'nope' });
      assert.equal(editor.openDialog('link'), true);
      assert.equal(document.querySelector('.se-dialog-backdrop').parentElement, document.body);
    });
  } finally {
    box.remove();
  }
});

test('HOST_UPLOAD is internal: exported by editor.js, not by the public entry', async () => {
  const index = await import('../src/index.js');
  const core = await import('../src/editor.js');
  assert.equal(typeof core.HOST_UPLOAD, 'symbol');
  assert.ok(!('HOST_UPLOAD' in index));
  assert.ok(!Object.values(index).includes(core.HOST_UPLOAD));
});

test('onDirty may destroy the editor: onChange is then skipped, nothing throws', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  const root = document.createElement('div');
  const editor = createEditor(root, {
    toolbar: false,
    onDirty: () => {
      events.push('dirty');
      editor.destroy();
    },
    onChange: () => events.push('change'),
  });
  tiptap(root).commands.insertContent('x');
  t.mock.timers.tick(1000);
  assert.deepEqual(events, ['dirty']);
  assert.equal(editor.getHtml(), '');
});

test('node views: Edit text follows the labels; hidden in read-only; shown without onOpenDialog', async () => {
  const html = FIXTURES.imageGrid + FIXTURES.mediaMedium;
  const rec = recorder();
  await withEditor({ toolbar: false, html, labels: 'vi', onOpenDialog: rec.handler }, (editor, root) => {
    const buttons = () => [...root.querySelectorAll('.se-node__edit')];
    assert.equal(buttons().length, 2);
    for (const b of buttons()) {
      assert.equal(b.textContent, 'Sửa');
      assert.equal(b.hidden, false);
    }
    editor.setOptions({ labels: { edit: 'Change' } });
    for (const b of buttons()) assert.equal(b.textContent, 'Change');
    editor.setOptions({ readOnly: true });
    for (const b of buttons()) assert.equal(b.hidden, true);
    editor.setOptions({ readOnly: false });
    for (const b of buttons()) assert.equal(b.hidden, false);

    // The Edit button opens the dialog with the node's position.
    buttons()[0].click();
    assert.equal(rec.ctx.type, 'imageGrid');
    assert.equal(rec.ctx.pos, 0);
  });
  await withEditor({ toolbar: false, html, readOnly: true, onOpenDialog: rec.handler }, (editor, root) => {
    for (const b of root.querySelectorAll('.se-node__edit')) {
      assert.equal(b.hidden, true);
      assert.equal(b.textContent, 'Edit');
    }
  });
  // Without onOpenDialog: every dialog block has a built-in dialog.
  await withEditor({ toolbar: false, html }, (editor, root) => {
    for (const b of root.querySelectorAll('.se-node__edit')) assert.equal(b.hidden, false);
  });
});

const EMPTY_BLOCKS = '<div class="se-image-grid" data-columns="3"></div><div class="se-slider" data-ratio="16/9"></div>';

test('empty image grid and slider: the hint comes from the labels, with the Edit label in it', async () => {
  const hints = (root) => [...root.querySelectorAll('.se-node__empty')].map((e) => e.textContent);
  const expected = (labels) => [
    formatLabel(labels.imageGridEmpty, labels.edit),
    formatLabel(labels.sliderEmpty, labels.edit),
  ];
  await withEditor({ toolbar: false, html: EMPTY_BLOCKS }, (editor, root) => {
    assert.deepEqual(hints(root), expected(locales.en));
    assert.deepEqual(hints(root), ['Image grid — click Edit to add images', 'Slider — click Edit to add slides']);
    editor.setOptions({ labels: 'vi' });
    assert.deepEqual(hints(root), expected(locales.vi));
    assert.equal(root.querySelector('.se-node__edit').textContent, locales.vi.edit);
    editor.setOptions({ labels: { edit: 'Change' } });
    assert.deepEqual(hints(root), ['Image grid — click Change to add images', 'Slider — click Change to add slides']);
  });
  await withEditor({ toolbar: false, html: EMPTY_BLOCKS, labels: 'vi' }, (editor, root) => {
    assert.deepEqual(hints(root), expected(locales.vi));
  });
});

// --- Dialog contexts ------------------------------------------------------------------------------------

const GRID = '<p>ab</p>' + FIXTURES.imageGrid;
const NEW_ITEMS = { items: [{ src: '/img/z.png', alt: 'Z', caption: '' }], columns: 1, width: 100, align: 'left' };

test('a context follows its node and apply updates that node', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: GRID, onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setNodeSelection(4);
    assert.equal(editor.openDialog('imageGrid'), true);
    const { ctx, attrs } = rec.calls[0];
    assert.equal(ctx.type, 'imageGrid');
    assert.equal(ctx.isEdit, true);
    assert.equal(ctx.pos, 4);
    assert.equal(attrs.columns, 2);
    tt.commands.insertContentAt(1, 'xyz');
    assert.equal(ctx.pos, 7);
    assert.equal(ctx.closed, false);
    assert.equal(ctx.apply(NEW_ITEMS), true);
    assert.equal(ctx.closed, true);
    assert.equal(ctx.signal.aborted, true);
    assert.equal(
      editor.getHtml(),
      '<p>xyzab</p><div class="se-image-grid se-image-grid--cols-1" data-columns="1">' +
        '<figure class="se-figure"><img src="/img/z.png" alt="Z" loading="lazy"></figure></div>',
    );
    assert.equal(ctx.apply(NEW_ITEMS), false);
  });
});

test('deleting the node cancels the context; apply and remove then do nothing', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: GRID, onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setNodeSelection(4);
    editor.openDialog('imageGrid');
    const { ctx } = rec;
    let aborted = 0;
    ctx.signal.addEventListener('abort', () => aborted++);
    tt.commands.deleteSelection();
    assert.equal(aborted, 1);
    assert.equal(ctx.closed, true);
    const before = editor.getHtml();
    assert.equal(ctx.apply(NEW_ITEMS), false);
    assert.equal(ctx.remove(), false);
    assert.equal(editor.getHtml(), before);
  });
});

test('undo of the insert that made a node cancels its context', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: '<p>ab</p>', onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    editor.openDialog('imageGrid');
    rec.ctx.apply(NEW_ITEMS);
    let at = -1;
    tt.state.doc.descendants((n, p) => {
      if (n.type.name === 'imageGrid') at = p;
    });
    assert.ok(at >= 0);
    tt.commands.setNodeSelection(at);
    editor.openDialog('imageGrid');
    const { ctx } = rec;
    assert.equal(ctx.pos, at);
    tt.commands.undo();
    assert.equal(ctx.closed, true);
  });
});

test('setHtml, a second dialog, readOnly and destroy close the open context', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: GRID, onOpenDialog: rec.handler }, (editor, root) => {
    tiptap(root).commands.setNodeSelection(4);
    editor.openDialog('imageGrid');
    const first = rec.ctx;
    editor.setHtml(GRID);
    assert.equal(first.signal.aborted, true);

    editor.openDialog('badge');
    const second = rec.ctx;
    assert.equal(second.isEdit, false);
    assert.equal(second.pos, null);
    editor.openDialog('link');
    assert.equal(second.signal.aborted, true);
    const third = rec.ctx;
    editor.setOptions({ readOnly: true });
    assert.equal(third.signal.aborted, true);
    assert.equal(editor.openDialog('link'), false);
    assert.equal(rec.calls.length, 3);
    editor.setOptions({ readOnly: false });
    editor.openDialog('link');
    const fourth = rec.ctx;
    editor.destroy();
    assert.equal(fourth.signal.aborted, true);
    assert.equal(fourth.apply({ href: '/x' }), false);
  });
});

test('insert contexts: apply inserts at the selection, remove() returns false', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: '<p>Status:</p>', onOpenDialog: rec.handler }, (editor, root) => {
    tiptap(root).commands.setTextSelection(8);
    editor.openDialog('badge');
    const { ctx, attrs } = rec.calls[0];
    assert.deepEqual(attrs, { text: '', variant: 'success' });
    assert.equal(ctx.remove(), false);
    assert.equal(ctx.closed, false);
    assert.equal(ctx.apply({ text: 'Done', variant: 'success' }), true);
    assert.equal(editor.getHtml(), '<p>Status:<span class="se-badge se-badge--success" data-variant="success">Done</span></p>');
  });
});

// --- Insert flow: never over a selected block; a line under a new image ---------------------------------

const ONE = { items: [{ src: '/img/z.png', alt: 'Z', caption: '' }], columns: 1, width: 100, align: 'left' };
const ONE_HTML = '<div class="se-image-grid se-image-grid--cols-1" data-columns="1"><figure class="se-figure"><img src="/img/z.png" alt="Z" loading="lazy"></figure></div>';
const SLIDE_HTML = '<div class="se-slider" data-ratio="16/9"><div class="se-slider__track"><figure class="se-slide"><img src="/img/s.png" alt="S" loading="lazy"></figure></div></div>';
const BADGE_HTML = '<span class="se-badge se-badge--danger" data-variant="danger">Faulty</span>';
const cellTable = (cell) =>
  '<table class="se-table" style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>' +
  `<tbody><tr><td>${cell}</td><td><p>b</p></td></tr></tbody></table>`;

/** Opens `type` at the selection with a recording host and applies `attrs`. Returns the attrs the host got. */
function insertWith(editor, rec, type, attrs) {
  assert.equal(editor.openDialog(type), true);
  const { attrs: given, ctx } = rec.calls.at(-1);
  assert.equal(ctx.isEdit, false);
  assert.equal(ctx.apply(attrs), true);
  return given;
}

test('an image grid inserted into an empty cell gets a line under it, with the cursor there', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: cellTable('<p></p>') + '<p>end</p>', onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setTextSelection(4); // the empty paragraph of the first cell
    insertWith(editor, rec, 'imageGrid', ONE);
    assert.equal(editor.getHtml(), cellTable(`${ONE_HTML}<p></p>`) + '<p>end</p>');
    const sel = tt.state.selection;
    assert.ok(sel instanceof TextSelection);
    assert.equal(sel.$from.parent.type.name, 'paragraph');
    assert.equal(sel.$from.node(-1).type.name, 'tableCell');
    assert.equal(sel.$from.index(-1), 1, 'the line after the grid');

    // Then a badge goes on that line, under the image.
    insertWith(editor, rec, 'badge', { text: 'Faulty', variant: 'danger' });
    assert.equal(editor.getHtml(), cellTable(`${ONE_HTML}<p>${BADGE_HTML}</p>`) + '<p>end</p>');
  });
});

test('an image grid at the end of the document gets a line under it; one undo step removes both', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: '<p>ab</p>', onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setTextSelection(3);
    insertWith(editor, rec, 'imageGrid', ONE);
    assert.equal(editor.getHtml(), `<p>ab</p>${ONE_HTML}`);
    assert.equal(tt.state.doc.childCount, 3);
    assert.ok(tt.state.selection instanceof TextSelection);
    assert.equal(tt.state.selection.from, tt.state.doc.content.size - 1, 'in the last, empty paragraph');
    assert.equal(editor.run('undo'), true);
    assert.equal(editor.getHtml(), '<p>ab</p>');
    assert.equal(tt.state.doc.childCount, 1);
  });
});

test('a new block that something follows gets no extra line and stays selected', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: `${ONE_HTML}<p>x</p>`, onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setNodeSelection(0);
    insertWith(editor, rec, 'slider', { items: [{ src: '/img/s.png', alt: 'S' }], ratio: '16/9', autoplay: 0 });
    assert.equal(editor.getHtml(), `${ONE_HTML}${SLIDE_HTML}<p>x</p>`, 'after the selected grid, which stays');
    const sel = tt.state.selection;
    assert.ok(sel instanceof NodeSelection);
    assert.equal(sel.node.type.name, 'slider');
    assert.equal(sel.from, 1);
  });
});

test('a badge inserted while a block is selected goes on a new line after it (top level and in a cell)', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: `${ONE_HTML}<p>x</p>`, onOpenDialog: rec.handler }, (editor, root) => {
    tiptap(root).commands.setNodeSelection(0);
    insertWith(editor, rec, 'badge', { text: 'Faulty', variant: 'danger' });
    assert.equal(editor.getHtml(), `${ONE_HTML}<p>${BADGE_HTML}</p><p>x</p>`);
  });
  await withEditor({ toolbar: false, html: cellTable(ONE_HTML), onOpenDialog: rec.handler }, (editor, root) => {
    tiptap(root).commands.setNodeSelection(3); // the grid in the first cell
    insertWith(editor, rec, 'badge', { text: 'Faulty', variant: 'danger' });
    assert.equal(editor.getHtml(), cellTable(`${ONE_HTML}<p>${BADGE_HTML}</p>`));
  });
});

test('a slider inserted while the last block of a cell is selected goes after it, with a line under it', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: cellTable(ONE_HTML), onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setNodeSelection(3); // the grid in the first cell
    insertWith(editor, rec, 'slider', { items: [{ src: '/img/s.png', alt: 'S' }], ratio: '16/9', autoplay: 0 });
    assert.equal(editor.getHtml(), cellTable(`${ONE_HTML}${SLIDE_HTML}<p></p>`));
    const sel = tt.state.selection;
    assert.ok(sel instanceof TextSelection);
    assert.equal(sel.$from.node(-1).type.name, 'tableCell');
    assert.equal(editor.run('undo'), true);
    assert.equal(editor.getHtml(), cellTable(ONE_HTML));
  });
});

test('a media block inserted while a block is selected goes after it', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: `${ONE_HTML}<p>x</p>`, onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setNodeSelection(0);
    insertWith(editor, rec, 'media', { src: '/img/m.png', alt: 'M', side: 'left', size: 'md' });
    assert.match(editor.getHtml(), new RegExp(`^${ONE_HTML}<div class="se-media se-media--left se-media--md">.*<h3></h3></div></div><p>x</p>$`));
    assert.equal(tt.state.selection.$from.parent.type.name, 'heading', 'the cursor in the new block');
  });
});

test('a node-selected badge is never replaced: a block goes after it (splitting the paragraph), a badge next to it', async () => {
  const BADGE = '<span class="se-badge se-badge--success" data-variant="success">b</span>';
  const html = `<p>a${BADGE}c</p>`;
  const cases = [
    ['imageGrid', ONE, `<p>a${BADGE}</p>${ONE_HTML}<p>c</p>`],
    ['badge', { text: 'Faulty', variant: 'danger' }, `<p>a${BADGE}${BADGE_HTML}c</p>`],
  ];
  for (const [type, attrs, expected] of cases) {
    const rec = recorder();
    await withEditor({ toolbar: false, html, onOpenDialog: rec.handler }, (editor, root) => {
      const tt = tiptap(root);
      editor.openDialog(type); // an insert context, opened with a text cursor
      tt.commands.setNodeSelection(2); // then the badge is node-selected
      assert.equal(tt.state.selection.node.type.name, 'badge');
      assert.equal(rec.calls.at(-1).ctx.apply(attrs), true);
      assert.equal(editor.getHtml(), expected, type);
      assert.equal(editor.run('undo'), true);
      assert.equal(editor.getHtml(), html, `${type}: one undo step`);
    });
  }
});

test('the image grid defaults: 1 column in a table cell, 3 elsewhere', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: '<p>x</p>' + FIXTURES.table, onOpenDialog: rec.handler }, (editor, root) => {
    const tt = tiptap(root);
    tt.commands.setTextSelection(1);
    editor.openDialog('imageGrid');
    assert.deepEqual(rec.calls.at(-1).attrs, { items: [], columns: 3, width: 100, align: 'left' });
    const cells = [];
    tt.state.doc.descendants((n, p) => {
      if (n.type.name === 'tableHeader' || n.type.name === 'tableCell') cells.push(p);
    });
    for (const pos of [cells[0], cells.at(-1)]) {
      tt.commands.setTextSelection(pos + 2); // in a header cell, then in a body cell
      assert.match(tt.state.selection.$from.node(-1).type.name, /^table(Header|Cell)$/);
      editor.openDialog('imageGrid');
      assert.deepEqual(rec.calls.at(-1).attrs, { items: [], columns: 1, width: 100, align: 'left' });
    }
  });
});

test('remove() deletes the node of its own type only', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: GRID, onOpenDialog: rec.handler }, (editor, root) => {
    tiptap(root).commands.setNodeSelection(4);
    editor.openDialog('imageGrid');
    assert.equal(rec.ctx.remove(), true);
    assert.equal(editor.getHtml(), '<p>ab</p>');
  });
});

test('onOpenDialog returning false: the built-in dialog opens (link, then badge)', async () => {
  const rec = recorder(false);
  await withEditor({ toolbar: false, html: '<p>x</p>', onOpenDialog: rec.handler }, (editor) => {
    assert.equal(editor.openDialog('link'), true);
    assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 1);
    assert.equal(rec.calls[0].ctx.closed, false);
    assert.equal(editor.openDialog('badge'), true);
    assert.equal(rec.calls[0].ctx.closed, true);
    assert.equal(rec.calls[1].ctx.closed, false);
    const backdrops = document.querySelectorAll('.se-dialog-backdrop');
    assert.equal(backdrops.length, 1);
    assert.equal(backdrops[0].querySelector('.se-dialog__title').textContent, locales.en.badge);
  });
});

test('openDialog is refused in read-only mode, for unknown types and for blocks not loaded', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, readOnly: true, onOpenDialog: rec.handler }, (editor) => {
    assert.equal(editor.openDialog('link'), false);
    assert.equal(editor.openDialog('imageGrid'), false);
  });
  await withEditor({ toolbar: false, blocks: ['table'], onOpenDialog: rec.handler }, (editor) => {
    assert.equal(editor.openDialog('imageGrid'), false);
    assert.equal(editor.openDialog('bogus'), false);
    assert.equal(editor.openDialog('constructor'), false);
  });
  assert.equal(rec.calls.length, 0);
  // The table is a dialog block: its dialog opens with the insert defaults.
  await withEditor({ toolbar: false, blocks: ['table'], onOpenDialog: rec.handler }, (editor) => {
    assert.equal(editor.openDialog('table'), true);
    assert.equal(rec.calls.length, 1);
    assert.equal(rec.calls[0].type, 'table');
    assert.deepEqual(rec.calls[0].attrs, { layout: false, columns: 3, rows: 3, header: true });
  });
});

test('an open built-in dialog stays open when a dialog that cannot open is asked for', async () => {
  await withEditor({ toolbar: false, html: '<p>ab</p>', blocks: ['table'] }, (editor) => {
    assert.equal(editor.openDialog('link'), true);
    const backdrop = document.querySelector('.se-dialog-backdrop');
    const url = backdrop.querySelector('input[type=url]');
    assert.equal(document.activeElement, url);
    assert.equal(editor.openDialog('imageGrid'), false); // not loaded
    assert.equal(editor.openDialog('bogus'), false);
    assert.ok(backdrop.isConnected);
    assert.equal(document.activeElement, url);
  });
});

test('onOpenDialog gets a JSON copy of the attrs', async () => {
  const rec = recorder();
  await withEditor({ toolbar: false, html: GRID, onOpenDialog: rec.handler }, (editor, root) => {
    tiptap(root).commands.setNodeSelection(4);
    editor.openDialog('imageGrid');
    rec.calls[0].attrs.items.length = 0;
    assert.equal(tiptap(root).state.doc.nodeAt(4).attrs.items.length, 2);
  });
});

// --- Destroy --------------------------------------------------------------------------------------------

test('destroy: idempotent, removes the frame and an open dialog, then every method is a no-op', async () => {
  const root = document.createElement('div');
  document.body.append(root);
  const editor = createEditor(root, { html: '<p>x</p>' });
  editor.openDialog('link');
  assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 1);
  editor.destroy();
  editor.destroy();
  assert.equal(root.children.length, 0);
  assert.equal(document.querySelectorAll('.se-dialog-backdrop').length, 0);
  assert.equal(editor.getHtml(), '');
  editor.setHtml('<p>y</p>');
  editor.setOptions({ readOnly: true });
  editor.focus();
  assert.equal(editor.run('bold'), false);
  assert.equal(editor.openDialog('link'), false);
  root.remove();
  await frame();
});

test('adopt mode: destroy leaves the toolbar markup and stops listening', async () => {
  const toolbar = document.createElement('div');
  toolbar.innerHTML = '<button type="button" data-se-cmd="bold" data-se-active="bold">B</button>';
  const root = document.createElement('div');
  const editor = createEditor(root, { toolbar, html: '<p>x</p>' });
  editor.destroy();
  assert.equal(toolbar.children.length, 1);
  assert.equal(root.children.length, 0);
  toolbar.firstElementChild.click(); // no error, nothing to run
});

// --- Import safety --------------------------------------------------------------------------------------

test('importing the public entry touches no DOM (no jsdom in the child process)', () => {
  const url = new URL('../src/index.js', import.meta.url).href;
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', `const m = await import(${JSON.stringify(url)}); if (typeof m.createEditor !== 'function') process.exit(2);`],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
});

test('defineSmoothEditor does nothing without a DOM; the element entry imports cleanly (no jsdom in the child process)', () => {
  const index = new URL('../src/index.js', import.meta.url).href;
  const auto = new URL('../src/element-auto.js', import.meta.url).href;
  const code = `
    const m = await import(${JSON.stringify(index)});
    if (typeof m.defineSmoothEditor !== 'function' || m.defineSmoothEditor() !== null) process.exit(2);
    await import(${JSON.stringify(auto)});
    if (typeof globalThis.customElements !== 'undefined') process.exit(3);`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

// <smooth-editor> under jsdom. jsdom has custom elements and attachInternals(), but no ElementInternals.setFormValue,
// no form-associated callbacks and no FormData entry for the element: setFormValue is patched with a recorder below
// and the form callbacks are called directly. Real form association is in the manual checklist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { defineSmoothEditor, locales } from '../src/index.js';
import { FIXTURES } from './fixtures.js';
import { readBack } from './helpers.js';

const en = locales.en;
const vi = locales.vi;

// --- setFormValue recorder (before any element is constructed) -------------------------------------------

/** Every setFormValue call: { el, value, state }. */
const formCalls = [];
const owners = new WeakMap();
const attachInternals = window.HTMLElement.prototype.attachInternals;
window.HTMLElement.prototype.attachInternals = function () {
  const internals = attachInternals.call(this);
  owners.set(internals, this);
  return internals;
};
window.ElementInternals.prototype.setFormValue = function (value, state) {
  formCalls.push({ el: owners.get(this), value, state });
};
const formValues = (el) => formCalls.filter((c) => c.el === el).map((c) => [c.value, c.state]);
const lastFormValue = (el) => formValues(el).at(-1)?.[0];

// --- Elements created before the definition (each test file runs in its own process) -----------------------

const THEME = { accent: '#e11d48' };
const early = document.createElement('smooth-editor');
early.value = '<p>early</p>';
early.theme = THEME;
early.readOnly = true;
early.labels = { bold: 'Fett' };

const earlyConnected = document.createElement('div');
earlyConnected.innerHTML = '<smooth-editor value="&lt;p&gt;parsed&lt;/p&gt;" locale="vi"></smooth-editor>';
document.body.append(earlyConnected);

const Ctor = defineSmoothEditor();

// --- Helpers -----------------------------------------------------------------------------------------------

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const frame = () => new Promise((resolve) => setTimeout(resolve, 40));
const microtasks = async () => {
  for (let i = 0; i < 3; i++) await Promise.resolve();
};

const surface = (el) => el.querySelector(':scope > .se-editor .ProseMirror');
const tiptap = (el) => surface(el).editor;
const backdrop = () => [...document.querySelectorAll('.se-dialog-backdrop')].at(-1) ?? null;
const toolbarItem = (el, selector) => el.querySelector(`:scope > .se-editor > .se-toolbar ${selector}`);

/** A <smooth-editor> with these attributes (not connected). */
function make(attrs = {}) {
  const el = document.createElement('smooth-editor');
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el;
}

/** Appends `el` (or a new one with `attrs`) to `parent`, runs fn(el), then removes it and any dialog left over. */
async function withElement(attrs, fn, parent = document.body) {
  const el = attrs instanceof window.Node ? attrs : make(attrs); // a Node: an element not upgraded yet is no Ctor
  parent.append(el);
  try {
    await fn(el);
  } finally {
    el.remove();
    await microtasks();
    for (const b of document.querySelectorAll('.se-dialog-backdrop')) b.remove();
    await frame(); // let Tiptap's delayed focus run before the next test
  }
}

/** Records the input and change events that reach `target`. */
function record(target) {
  const log = [];
  for (const type of ['input', 'change']) target.addEventListener(type, (e) => log.push(e));
  return log;
}

/** An edit the way a user's typing ends up: a transaction that inserts text at the selection. */
function typeText(el, text) {
  const { view } = tiptap(el);
  view.dispatch(view.state.tr.insertText(text));
}

const focus = (el) => surface(el).dispatchEvent(new window.FocusEvent('focus'));
const blur = (el) => surface(el).dispatchEvent(new window.FocusEvent('blur'));

// --- Registration ------------------------------------------------------------------------------------------

test('defineSmoothEditor registers smooth-editor once and returns the same constructor on later calls', () => {
  assert.equal(typeof Ctor, 'function');
  assert.equal(customElements.get('smooth-editor'), Ctor);
  assert.equal(defineSmoothEditor(), Ctor);
  assert.equal(Ctor.formAssociated, true);
  assert.ok(document.createElement('smooth-editor') instanceof Ctor);
});

test('a tag defined first by someone else wins; defineSmoothEditor returns it and does not throw (separate process)', () => {
  const setup = new URL('./setup.js', import.meta.url).href;
  const index = new URL('../src/index.js', import.meta.url).href;
  const code = `
    class Dummy extends HTMLElement {}
    customElements.define('smooth-editor', Dummy);
    const { defineSmoothEditor } = await import(${JSON.stringify(index)});
    if (defineSmoothEditor() !== Dummy || defineSmoothEditor() !== Dummy) process.exit(3);`;
  const result = spawnSync(process.execPath, ['--import', setup, '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

// --- Upgrade -----------------------------------------------------------------------------------------------

test('properties set before the upgrade are applied; readOnly is reflected; the accessors take over', async () => {
  await withElement(early, (el) => {
    assert.ok(el instanceof Ctor);
    for (const prop of ['value', 'theme', 'readOnly', 'labels']) assert.ok(!Object.hasOwn(el, prop), prop);
    assert.equal(el.value, '<p>early</p>');
    assert.equal(el.getAttribute('readonly'), '');
    assert.equal(surface(el).getAttribute('contenteditable'), 'false');
    assert.equal(el.querySelector('.se-editor').style.getPropertyValue('--se-accent'), '#e11d48');
    assert.deepEqual(el.theme, THEME);
    assert.equal(toolbarItem(el, '[data-se-cmd="bold"]').title, 'Fett');
    el.readOnly = false;
    assert.equal(el.hasAttribute('readonly'), false);
    assert.equal(surface(el).getAttribute('contenteditable'), 'true');
  });
});

test('an element in the document before the definition is upgraded by it', async () => {
  const el = earlyConnected.firstElementChild;
  assert.ok(el instanceof Ctor);
  assert.equal(el.value, '<p>parsed</p>');
  assert.equal(toolbarItem(el, '[data-se-cmd="bold"]').title, vi.bold);
  earlyConnected.remove();
  await microtasks();
  assert.equal(el.querySelector('.se-editor'), null);
});

// --- Create ------------------------------------------------------------------------------------------------

test('connecting creates the built-in frame as the last child; the element gets no attributes of its own', async () => {
  const el = make({ name: 'body' });
  const own = document.createElement('p');
  own.textContent = 'host child';
  el.append(own);
  await withElement(el, () => {
    assert.ok(el.querySelector(':scope > .se-editor > .se-toolbar[role=toolbar]'));
    assert.ok(el.querySelector(':scope > .se-editor > .se-editor__host > .ProseMirror'));
    assert.deepEqual(el.getAttributeNames(), ['name']);
    assert.equal(el.firstElementChild, own);
    assert.equal(el.lastElementChild.className, 'se-editor');
    assert.equal(el.children.length, 2);
  });
  assert.deepEqual([...el.children], [own], 'teardown removes only the frame');
});

test('a clone of a live element drops the copied frame, starts from its value attribute and keeps host children', async () => {
  const el = make({ value: '<p>a</p>' });
  const own = document.createElement('p');
  own.className = 'host';
  own.textContent = 'host child';
  el.append(own);
  await withElement(el, async () => {
    typeText(el, 'x');
    const edited = el.value;
    assert.notEqual(edited, '<p>a</p>');
    const frame = el.querySelector(':scope > .se-editor');
    const clone = el.cloneNode(true); // as a snapshot cache does with the whole page
    assert.equal(clone.querySelectorAll(':scope > .se-editor').length, 1, 'a dead copy of the frame');
    await withElement(clone, () => {
      assert.equal(clone.querySelectorAll(':scope > .se-editor').length, 1, 'only the live frame');
      assert.ok(surface(clone).editor, 'live');
      assert.equal(surface(clone).getAttribute('contenteditable'), 'true');
      // Custom elements have no cloning hook: like a new element, the clone's value comes from its value attribute.
      assert.equal(clone.value, '<p>a</p>');
      assert.deepEqual([...clone.children].map((c) => c.className), ['host', 'se-editor']);
      typeText(clone, 'c');
      assert.equal(el.value, edited, 'the original is independent');
    });
    assert.equal(el.querySelector(':scope > .se-editor'), frame);
    assert.equal(el.querySelectorAll(':scope > .se-editor').length, 1);
    assert.equal(el.value, edited);
    assert.equal(el.firstElementChild, own);
  });
});

// --- Initial value -----------------------------------------------------------------------------------------

test('the initial value: the value property set before connect, else the value attribute, else empty', async () => {
  await withElement({ value: FIXTURES.callout }, (el) => {
    assert.equal(el.value, FIXTURES.callout);
    assert.equal(el.defaultValue, FIXTURES.callout);
  });
  const el = make({ value: FIXTURES.callout });
  el.value = FIXTURES.steps;
  assert.equal(el.value, FIXTURES.steps, 'the pending value before connect');
  await withElement(el, () => {
    assert.equal(el.value, FIXTURES.steps);
  });
  await withElement({}, (el2) => {
    assert.equal(el2.value, '');
  });
});

test('hostile values are cleaned exactly as the editor cleans them, from the attribute and the property', async () => {
  const hostile =
    '<p>a<script>alert(1)</script><img src="x" onerror="alert(1)"> <a href="javascript:alert(1)">j</a> ' +
    '<a href="//evil.example/x">p</a></p><script>alert(2)</script>' +
    '<div class="se-image-grid se-image-grid--cols-1"><figure><img src="data:image/png;base64,AAAA" alt="d"></figure></div>';
  const expected = readBack(hostile);
  assert.doesNotMatch(expected, /script|onerror|javascript:|data:|\/\/evil/);
  await withElement({ value: hostile }, (el) => {
    assert.equal(el.value, expected);
    el.value = `<p>x</p>${hostile}`;
    assert.equal(el.value, readBack(`<p>x</p>${hostile}`));
    assert.doesNotMatch(el.value, /script|onerror|javascript:|data:|\/\/evil/);
    assert.equal(el.querySelector('script'), null);
  });
});

// --- The value property ------------------------------------------------------------------------------------

test('value: get is the live HTML; set replaces the content without events; echoes change nothing', async () => {
  await withElement({ 'change-delay': '0' }, async (el) => {
    const log = record(el);
    typeText(el, 'typed');
    assert.equal(el.value, '<p>typed</p>', 'live, before the debounce');
    await tick();
    assert.equal(log.length, 1);

    el.value = '<p>one</p>';
    assert.equal(el.value, '<p>one</p>');
    await tick();
    assert.equal(log.length, 1, 'no event for a value set');

    const doc = tiptap(el).state.doc;
    el.value = '<p>one</p>'; // the current HTML
    el.value = el.value;
    assert.equal(tiptap(el).state.doc, doc);

    el.value = '<p>two'; // not normalized: the raw string is remembered
    const doc2 = tiptap(el).state.doc;
    assert.notEqual(doc2, doc);
    assert.equal(el.value, '<p>two</p>');
    el.value = '<p>two';
    el.value = '<p>two</p>';
    assert.equal(tiptap(el).state.doc, doc2);

    el.value = null;
    assert.equal(el.value, '');
  });
});

test('value before connect: get gives the pending value; a set after teardown is used on re-create', async () => {
  const el = make();
  assert.equal(el.value, '');
  el.setAttribute('value', '<p>default</p>');
  assert.equal(el.value, '<p>default</p>');
  el.value = '<p>pending</p>';
  assert.equal(el.value, '<p>pending</p>');
  await withElement(el, () => assert.equal(el.value, '<p>pending</p>'));
  el.value = '<p>later</p>';
  await withElement(el, () => assert.equal(el.value, '<p>later</p>'));
});

test('defaultValue reflects the value attribute; a change replaces the content only while the value is not dirty', async () => {
  await withElement({ value: '<p>a</p>' }, (el) => {
    assert.equal(el.defaultValue, '<p>a</p>');
    el.defaultValue = '<p>b</p>';
    assert.equal(el.getAttribute('value'), '<p>b</p>');
    assert.equal(el.value, '<p>b</p>');
    el.removeAttribute('value');
    assert.equal(el.value, '');
    el.setAttribute('value', '<p>c</p>');
    assert.equal(el.value, '<p>c</p>');

    typeText(el, 'x'); // a user edit, still inside the debounce
    const edited = el.value;
    assert.notEqual(edited, '<p>c</p>');
    el.setAttribute('value', '<p>d</p>');
    assert.equal(el.value, edited);
  });
  await withElement({ value: '<p>a</p>' }, (el) => {
    el.value = '<p>set</p>';
    el.setAttribute('value', '<p>d</p>');
    assert.equal(el.value, '<p>set</p>');
  });
});

// --- Events ------------------------------------------------------------------------------------------------

test('input: one CustomEvent per debounced change (bubbles, composed, detail.html === value, target = the element)', async () => {
  await withElement({ 'change-delay': '0' }, async (el) => {
    const log = record(el);
    const outer = record(document.body);
    typeText(el, 'a');
    typeText(el, 'b');
    assert.equal(log.length, 0);
    await tick();
    assert.equal(log.length, 1);
    const [e] = log;
    assert.ok(e instanceof window.CustomEvent);
    assert.equal(e.type, 'input');
    assert.equal(e.bubbles, true);
    assert.equal(e.composed, true);
    assert.equal(e.target, el);
    assert.equal(e.detail.html, '<p>ab</p>');
    assert.equal(e.detail.html, el.value);
    assert.deepEqual(outer, [e]);
  });
});

test('change: on blur, only when the value changed since focus; after input', async () => {
  await withElement({ value: '<p>x</p>' }, async (el) => {
    const log = record(el);
    focus(el);
    blur(el);
    assert.deepEqual(log, [], 'focus and blur without an edit');

    focus(el);
    typeText(el, 'y');
    blur(el); // the core flushes the pending change first
    assert.deepEqual(log.map((e) => e.type), ['input', 'change']);
    const change = log[1];
    assert.equal(change.bubbles, true);
    assert.equal(change.composed, false);
    assert.equal(change.detail.html, '<p>yx</p>');
    assert.equal(change.detail.html, el.value);

    focus(el);
    el.value = '<p>set while focused</p>';
    blur(el);
    assert.equal(log.length, 2, 'a value set is not a change');
  });
});

test('native input and change events from inside stop at the element; the toolbar <select> still works', async () => {
  const form = document.createElement('form');
  document.body.append(form);
  const formLog = record(form);
  try {
    await withElement(
      { 'change-delay': '0' },
      async (el) => {
        const log = record(el);
        surface(el).dispatchEvent(new window.InputEvent('input', { bubbles: true, composed: true }));
        const select = toolbarItem(el, 'select[data-se-cmd="callout"]');
        select.value = 'info';
        select.dispatchEvent(new window.Event('change', { bubbles: true }));
        assert.deepEqual(log, []);
        assert.deepEqual(formLog, []);
        assert.match(el.value, /se-callout--info/, 'the callout command ran');
        await tick();
        assert.deepEqual(log.map((e) => [e.type, e.target === el]), [['input', true]]);
        assert.equal(formLog.length, 1);
      },
      form,
    );
  } finally {
    form.remove();
  }
});

test('output-mode and theme in inline mode emit one input with the new HTML; the form value follows', async () => {
  await withElement({ value: FIXTURES.callout }, (el) => {
    const log = record(el);
    el.theme = { accent: '#ff0000' };
    assert.equal(log.length, 0, 'classes mode: the HTML does not change');
    el.outputMode = 'inline';
    assert.equal(el.getAttribute('output-mode'), 'inline');
    assert.deepEqual(log.map((e) => e.type), ['input']);
    assert.match(log[0].detail.html, /style="/);
    assert.equal(log[0].detail.html, el.value);
    assert.equal(lastFormValue(el), el.value);
    el.theme = { variants: { warning: { bg: '#000000' } } };
    assert.equal(log.length, 2);
    assert.notEqual(log[1].detail.html, log[0].detail.html);
    assert.equal(lastFormValue(el), log[1].detail.html);
    el.setAttribute('output-mode', 'inline');
    assert.equal(log.length, 2, 'no change, no event');
    el.outputMode = null;
    assert.equal(log.length, 3);
    assert.equal(log[2].detail.html, FIXTURES.callout);
    assert.ok(log.every((e) => e.type === 'input'));
  });
});

test('while focused: output-mode and theme emit one input each and no change on blur; a value set emits nothing', async () => {
  await withElement({ value: FIXTURES.callout, 'change-delay': '0' }, async (el) => {
    const log = record(el);
    focus(el);
    el.outputMode = 'inline';
    el.theme = { variants: { warning: { bg: '#000000' } } };
    blur(el);
    await tick();
    assert.deepEqual(log.map((e) => e.type), ['input', 'input'], 'no change: the user edited nothing');

    focus(el);
    el.value = '<p>set</p>';
    blur(el);
    await tick();
    assert.equal(log.length, 2, 'a value set fires no event');

    focus(el);
    typeText(el, 'x');
    blur(el);
    assert.deepEqual(log.slice(2).map((e) => e.type), ['input', 'change'], 'a user edit still does');
    assert.equal(log.at(-1).detail.html, el.value);
  });
});

for (const [name, html] of [['table', FIXTURES.table], ['callout', FIXTURES.callout]]) {
  test(`a document ending in a ${name}: focus, selection and blur fire nothing and leave the value clean`, async () => {
    await withElement({ value: html, 'change-delay': '0' }, async (el) => {
      const log = record(el);
      const tt = tiptap(el);
      focus(el);
      tt.commands.setTextSelection(1);
      assert.equal(surface(el).lastElementChild.localName, 'p', 'the trailing paragraph was appended');
      blur(el);
      await tick();
      assert.deepEqual(log, []);
      assert.equal(el.value, html);
      el.setAttribute('value', '<p>new default</p>'); // not dirty: the default value still applies
      assert.equal(el.value, '<p>new default</p>');
    });
  });
}

test('an edit undone within change-delay fires no input and leaves the value clean', async () => {
  await withElement({ value: '<p>a</p>', 'change-delay': '0' }, async (el) => {
    const log = record(el);
    typeText(el, 'x');
    assert.equal(el.run('undo'), true);
    await tick();
    assert.deepEqual(log, []);
    el.setAttribute('value', '<p>b</p>');
    assert.equal(el.value, '<p>b</p>');
  });
});

// --- Form value --------------------------------------------------------------------------------------------

test('form value: set at create, after each input, empty as an empty string, never twice in a row', async () => {
  await withElement({ value: '<p>a</p>', 'change-delay': '0' }, async (el) => {
    assert.deepEqual(formValues(el), [['<p>a</p>', '<p>a</p>']]);
    typeText(el, 'b');
    await tick();
    assert.deepEqual(formValues(el).at(-1), ['<p>ba</p>', '<p>ba</p>']);
    el.theme = { accent: '#ff0000' }; // classes mode: same HTML
    el.value = '<p>ba</p>';
    assert.equal(formValues(el).length, 2);
    el.value = '';
    assert.deepEqual(formValues(el).at(-1), ['', '']);
    assert.equal(formValues(el).length, 3);
  });
});

test('submit: the form value gets the live HTML before the form sees the event, even inside the debounce', async () => {
  const form = document.createElement('form');
  document.body.append(form);
  let seen = null;
  let submits = 0;
  form.addEventListener('submit', (e) => {
    submits++;
    seen = lastFormValue(el);
    e.preventDefault();
  });
  const el = make({ value: '<p>a</p>' });
  try {
    await withElement(
      el,
      () => {
        typeText(el, 'new ');
        form.requestSubmit();
        assert.equal(submits, 1);
        assert.equal(seen, '<p>new a</p>');
        const count = formValues(el).length;
        form.requestSubmit();
        assert.equal(formValues(el).length, count, 'unchanged: no second call');
      },
      form,
    );
  } finally {
    form.remove();
  }
});

test('submit inside a shadow root: the listener sits on that root', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const form = document.createElement('form');
  shadow.append(form);
  let seen = null;
  form.addEventListener('submit', (e) => {
    seen = lastFormValue(el);
    e.preventDefault();
  });
  const el = make({ value: '<p>a</p>' });
  try {
    await withElement(
      el,
      () => {
        typeText(el, 'shadow ');
        form.requestSubmit();
        assert.equal(seen, '<p>shadow a</p>');
      },
      form,
    );
  } finally {
    host.remove();
  }
});

// --- Form callbacks ----------------------------------------------------------------------------------------

test('formResetCallback: back to the value attribute (or empty), even inside the debounce; no events; not dirty', async () => {
  await withElement({ value: '<p>a</p>', 'change-delay': '0' }, async (el) => {
    const log = record(el);
    el.value = '<p>set</p>';
    typeText(el, 'x');
    el.formResetCallback();
    assert.equal(el.value, '<p>a</p>');
    assert.equal(lastFormValue(el), '<p>a</p>');
    await tick();
    assert.deepEqual(log, []);
    el.setAttribute('value', '<p>b</p>'); // not dirty any more
    assert.equal(el.value, '<p>b</p>');
    el.removeAttribute('value');
    el.value = '<p>c</p>';
    el.formResetCallback();
    assert.equal(el.value, '');
  });
});

test('formDisabledCallback and the disabled attribute make the editor read-only and close an open dialog', async () => {
  await withElement({ value: '<p>a</p>' }, (el) => {
    const toolbar = el.querySelector('.se-toolbar');
    assert.equal(el.openDialog('link'), true);
    assert.ok(backdrop());
    el.formDisabledCallback(true);
    assert.equal(surface(el).getAttribute('contenteditable'), 'false');
    assert.equal(toolbar.hidden, true);
    assert.equal(backdrop(), null);
    el.formDisabledCallback(false);
    assert.equal(surface(el).getAttribute('contenteditable'), 'true');
    assert.equal(toolbar.hidden, false);

    el.readOnly = true;
    el.formDisabledCallback(true);
    el.formDisabledCallback(false);
    assert.equal(surface(el).getAttribute('contenteditable'), 'false', 'still readonly');
    el.readOnly = false;

    el.disabled = true;
    assert.equal(el.getAttribute('disabled'), '');
    assert.equal(surface(el).getAttribute('contenteditable'), 'false');
    assert.equal(toolbar.hidden, true);
    el.disabled = false;
    assert.equal(surface(el).getAttribute('contenteditable'), 'true');
  });
});

test('formStateRestoreCallback: restore sets the value; autocomplete is ignored; before connect it is used at create', async () => {
  await withElement({ value: '<p>a</p>' }, (el) => {
    const log = record(el);
    el.formStateRestoreCallback('<p>r</p>', 'restore');
    assert.equal(el.value, '<p>r</p>');
    el.formStateRestoreCallback('<p>auto</p>', 'autocomplete');
    el.formStateRestoreCallback(null, 'restore');
    assert.equal(el.value, '<p>r</p>');
    el.setAttribute('value', '<p>b</p>'); // dirty after a restore
    assert.equal(el.value, '<p>r</p>');
    assert.deepEqual(log, []);
  });
  const el = make({ value: '<p>a</p>' });
  el.formStateRestoreCallback('<p>early</p>', 'restore');
  await withElement(el, () => assert.equal(el.value, '<p>early</p>'));
});

// --- Live attributes and properties ------------------------------------------------------------------------

test('placeholder is live', async () => {
  await withElement({ placeholder: 'Write…' }, (el) => {
    const p = () => el.querySelector('p.is-editor-empty');
    assert.equal(p().getAttribute('data-placeholder'), 'Write…');
    el.placeholder = 'Other';
    assert.equal(p().getAttribute('data-placeholder'), 'Other');
    el.removeAttribute('placeholder');
    assert.equal(el.placeholder, '');
    assert.equal(p().getAttribute('data-placeholder'), '');
  });
});

test('locale: the attribute, else the nearest lang (vi, vi-VN → Vietnamese), unknown codes → English; labels on top', async () => {
  const bold = (el) => toolbarItem(el, '[data-se-cmd="bold"]').title;
  const wrap = document.createElement('div');
  document.body.append(wrap);
  try {
    await withElement({ locale: 'vi' }, (el) => {
      assert.equal(bold(el), vi.bold);
      el.locale = 'VI-vn';
      assert.equal(bold(el), vi.bold);
      el.locale = 'fr';
      assert.equal(bold(el), en.bold);
      wrap.setAttribute('lang', 'vi');
      el.removeAttribute('locale'); // follows the nearest lang now
      assert.equal(el.locale, null);
      assert.equal(bold(el), vi.bold);
      el.locale = 'vi';
      el.labels = { bold: 'X', italic: 5 };
      assert.equal(bold(el), 'X');
      assert.equal(toolbarItem(el, '[data-se-cmd="italic"]').title, vi.italic, 'non-strings are dropped');
      assert.equal(toolbarItem(el, '[data-se-cmd="underline"]').title, vi.underline);
      el.labels = null;
      assert.equal(bold(el), vi.bold);
    }, wrap);
    wrap.setAttribute('lang', 'vi-VN');
    await withElement({}, (el) => assert.equal(bold(el), vi.bold), wrap);
    wrap.setAttribute('lang', 'en-GB');
    await withElement({}, (el) => assert.equal(bold(el), en.bold), wrap);
    wrap.removeAttribute('lang');
    await withElement({}, (el) => assert.equal(bold(el), en.bold), wrap);
  } finally {
    wrap.remove();
  }
});

test('blocks: the loaded set is fixed at the first create; later changes only narrow the toolbar', async () => {
  await withElement({ blocks: 'badge, table' }, (el) => {
    assert.ok(toolbarItem(el, '[data-se-dialog="badge"]'));
    assert.ok(toolbarItem(el, '[data-se-dialog="table"]'));
    assert.equal(toolbarItem(el, '[data-se-dialog="slider"]'), null);
    el.blocks = 'badge';
    assert.equal(toolbarItem(el, '[data-se-dialog="table"]'), null);
    el.blocks = ['badge', 'slider'];
    assert.equal(el.getAttribute('blocks'), 'badge slider');
    assert.equal(toolbarItem(el, '[data-se-dialog="slider"]'), null, 'never loaded');
    el.blocks = null;
    assert.equal(el.blocks, null);
    assert.ok(toolbarItem(el, '[data-se-dialog="table"]'));
    el.blocks = '';
    assert.equal(toolbarItem(el, '[data-se-dialog="badge"]'), null);
  });
  await withElement({ blocks: '' }, (el) => {
    assert.equal(toolbarItem(el, '[data-se-dialog="badge"]'), null);
    assert.equal(el.run('steps'), false);
  });
});

test('min-height and change-delay are live', async () => {
  await withElement({ 'min-height': '300' }, async (el) => {
    const min = () => el.querySelector('.se-editor').style.getPropertyValue('--se-min-height');
    assert.equal(min(), '300px');
    el.minHeight = '20rem';
    assert.equal(min(), '20rem');
    el.minHeight = '1px;color:red';
    assert.equal(min(), '20rem', 'unsafe: ignored');
    el.minHeight = null;
    assert.equal(min(), '');

    const log = record(el);
    el.changeDelay = 0;
    assert.equal(el.getAttribute('change-delay'), '0');
    typeText(el, 'a');
    await tick();
    assert.equal(log.length, 1);
    el.changeDelay = 'soon'; // invalid: 300 ms
    typeText(el, 'b');
    await frame();
    assert.equal(log.length, 1);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(log.length, 2);
  });
});

test('uploadImage, requireAltText, maxUploadBytes and dialogContainer apply to the next dialog', async () => {
  const box = document.createElement('div');
  document.body.append(box);
  try {
    await withElement({}, (el) => {
      const uploadButtons = () => [...backdrop().querySelectorAll('.se-upload button')].filter((b) => b.textContent === en.upload);
      assert.equal(el.uploadImage, null);
      assert.equal(el.requireAltText, true);
      assert.equal(el.maxUploadBytes, 10 * 1024 * 1024);
      el.openDialog('media');
      assert.equal(uploadButtons().length, 0);
      el.uploadImage = async () => '/a.png';
      el.openDialog('media');
      assert.equal(uploadButtons().length, 1);
      el.requireAltText = false;
      el.maxUploadBytes = -5;
      assert.equal(el.requireAltText, false);
      assert.equal(el.maxUploadBytes, 10 * 1024 * 1024);
      el.maxUploadBytes = 1024;
      assert.equal(el.maxUploadBytes, 1024);
      el.dialogContainer = box;
      assert.equal(el.dialogContainer, box);
      el.openDialog('link');
      assert.equal(backdrop().parentElement, box);
      el.dialogContainer = 'nope';
      assert.equal(el.dialogContainer, null);
      el.openDialog('link');
      assert.equal(backdrop().parentElement, document.body);
    });
  } finally {
    box.remove();
  }
});

// --- Lifecycle ---------------------------------------------------------------------------------------------

test('a move keeps the editor, the undo history and an open dialog', async () => {
  const a = document.createElement('div');
  const b = document.createElement('div');
  document.body.append(a, b);
  try {
    await withElement(
      { value: '<p>x</p>' },
      async (el) => {
        const node = surface(el);
        typeText(el, 'typed ');
        assert.equal(el.openDialog('link'), true);
        const dialog = backdrop();
        b.append(el);
        await microtasks();
        assert.equal(surface(el), node);
        assert.ok(dialog.isConnected, 'the dialog stays open');
        const url = dialog.querySelector('input[type=url]');
        url.value = 'https://example.com/';
        dialog.querySelector('.se-btn--primary').click();
        assert.match(el.value, /<a [^>]*href="https:\/\/example\.com\/"/);
        // History groups close edits: one undo takes back the text typed before the move and the link after it.
        assert.equal(el.run('undo'), true);
        assert.equal(el.value, '<p>x</p>', 'undo works across the move');

        el.remove();
        a.append(el); // same task
        await microtasks();
        assert.equal(surface(el), node);
      },
      a,
    );
  } finally {
    a.remove();
    b.remove();
  }
});

test('removal tears down after a microtask: frame and dialog gone, upload aborted, pending edit emitted', async () => {
  let signal = null;
  const el = make({ value: '<p>x</p>', 'change-delay': '10000' });
  el.uploadImage = (file, options) => {
    signal = options.signal;
    return new Promise(() => {});
  };
  document.body.append(el);
  try {
    const log = record(el);
    el.openDialog('media');
    [...backdrop().querySelectorAll('.se-upload button')].find((b) => b.textContent === en.upload).click();
    const input = backdrop().querySelector('input[type=file]');
    Object.defineProperty(input, 'files', { value: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })] });
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.ok(signal && !signal.aborted);
    // The upload's own `change` stayed inside the dialog (on body): no element event.
    assert.deepEqual(log, []);

    typeText(el, 'late ');
    el.remove();
    assert.ok(el.querySelector('.se-editor'), 'not yet: the same task may add it back');
    await microtasks();
    assert.equal(el.querySelector('.se-editor'), null);
    assert.equal(backdrop(), null);
    assert.equal(signal.aborted, true);
    assert.deepEqual(log.map((e) => [e.type, e.detail.html]), [['input', '<p>late x</p>']]);
    assert.equal(el.value, '<p>late x</p>');
    assert.equal(lastFormValue(el), '<p>late x</p>');
    assert.equal(el.run('bold'), false);
    assert.equal(el.openDialog('link'), false);
  } finally {
    el.remove();
    await frame();
  }
});

test('re-append rebuilds with the kept HTML, the current attributes and properties, and the first loaded blocks', async () => {
  const el = make({ value: FIXTURES.table, blocks: 'badge table' });
  await withElement(el, (live) => {
    live.blocks = 'badge';
  });
  const old = el;
  assert.equal(el.querySelector('.se-editor'), null);
  el.locale = 'vi';
  el.theme = { accent: '#123456' };
  await withElement(el, () => {
    assert.equal(old, el);
    assert.equal(el.value, FIXTURES.table, 'the table survives (still loaded)');
    assert.ok(toolbarItem(el, '[data-se-dialog="badge"]'));
    assert.equal(toolbarItem(el, '[data-se-dialog="table"]'), null, 'the toolbar follows the attribute');
    assert.equal(toolbarItem(el, '[data-se-cmd="bold"]').title, vi.bold);
    assert.equal(el.querySelector('.se-editor').style.getPropertyValue('--se-accent'), '#123456');
    el.readOnly = true;
  });
  await withElement(el, () => {
    assert.equal(surface(el).getAttribute('contenteditable'), 'false');
  });
});

test('adoption into another document tears down; coming back rebuilds', async () => {
  const other = document.implementation.createHTMLDocument('');
  await withElement({ value: '<p>a</p>' }, async (el) => {
    const node = surface(el);
    other.adoptNode(el);
    await microtasks();
    assert.equal(el.querySelector('.se-editor'), null);
    assert.equal(el.value, '<p>a</p>');
    document.body.append(el);
    assert.notEqual(surface(el), node);
    assert.equal(el.value, '<p>a</p>');
  });
  assert.equal(typeof Ctor.prototype.connectedMoveCallback, 'function');
});

// --- Forms and buttons -------------------------------------------------------------------------------------

test('inside a form: no built control submits it or adds a form entry', async () => {
  const form = document.createElement('form');
  form.innerHTML = '<input name="title" value="t">';
  document.body.append(form);
  let submits = 0;
  form.addEventListener('submit', (e) => {
    submits++;
    e.preventDefault();
  });
  try {
    await withElement(
      { name: 'body', value: FIXTURES.mediaLeftSmall + FIXTURES.imageGrid + FIXTURES.table },
      async (el) => {
        const buttons = [...el.querySelectorAll('button')];
        assert.ok(buttons.length > 20);
        assert.ok(el.querySelectorAll('.se-node__edit').length >= 2, 'node-view buttons');
        for (const b of buttons) {
          b.click();
          for (const d of document.querySelectorAll('.se-dialog-backdrop')) d.remove();
        }
        assert.equal(submits, 0);
        assert.deepEqual([...new window.FormData(form)], [['title', 't']]);
        assert.equal(el.querySelector('[name]'), null, 'no named control in the editor');
      },
      form,
    );
  } finally {
    form.remove();
  }
});

// --- Methods -----------------------------------------------------------------------------------------------

test('focus, run and openDialog: forwarded while connected; no-ops while not', async () => {
  const el = make({ value: '<p>hello</p>' });
  assert.equal(el.run('bold'), false);
  assert.equal(el.openDialog('link'), false);
  el.focus(); // HTMLElement.focus: nothing happens on a detached element
  await withElement(el, async () => {
    el.focus();
    await frame();
    assert.equal(document.activeElement, surface(el));
    tiptap(el).commands.setTextSelection({ from: 1, to: 6 });
    assert.equal(el.run('bold'), true);
    assert.equal(el.value, '<p><strong>hello</strong></p>');
    assert.equal(el.openDialog('link'), true);
    assert.equal(backdrop().parentElement, document.body);
  });
});

test('a click on the element itself (label activation) focuses the editor', async () => {
  await withElement({ value: '<p>a</p>' }, async (el) => {
    document.body.focus();
    el.click();
    await frame();
    assert.equal(document.activeElement, surface(el));
  });
});

test('form is null without form-associated support (jsdom has no ElementInternals.form)', () => {
  assert.equal(make().form, null);
});

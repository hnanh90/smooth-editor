import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { mountDialog } from '../src/ui/dialogs/host.js';
import { UI_VARIABLES, contentVariables, copyVariables } from '../src/ui/dialogs/vars.js';
import { THEME_VARIABLES } from '../src/theme.js';
import { VARIANTS } from '../src/enums.js';
import { locales } from '../src/index.js';
import { backdrop, key, withEditor } from './dialog-helpers.js';

/** A mounted dialog with one control of each kind; records onSubmit and onCancel calls. */
function mountWithControls() {
  const calls = [];
  const shell = mountDialog({
    title: 'T',
    labels: locales.en,
    onCancel: () => calls.push('cancel'),
    onSubmit: () => calls.push('submit'),
  });
  const make = (html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const node = tpl.content.firstElementChild;
    shell.body.append(node);
    return node;
  };
  const controls = {
    text: make('<input type="text">'),
    url: make('<input type="url">'),
    number: make('<input type="number">'),
    plain: make('<input>'),
    radio: make('<input type="radio" name="r">'),
    checkbox: make('<input type="checkbox">'),
    file: make('<input type="file" hidden>'),
    button: make('<button type="button">B</button>'),
    select: make('<select><option>a</option></select>'),
    textarea: make('<textarea></textarea>'),
  };
  return { shell, calls, controls };
}

test('Enter in a text, url, number or untyped input submits and is consumed', () => {
  const { shell, calls, controls } = mountWithControls();
  try {
    for (const name of ['text', 'url', 'number', 'plain']) {
      calls.length = 0;
      assert.equal(key(controls[name], 'Enter'), false, name);
      assert.deepEqual(calls, ['submit'], name);
    }
  } finally {
    shell.close();
  }
});

test('Enter on a radio, checkbox, file input, button, select or textarea does not submit', () => {
  const { shell, calls, controls } = mountWithControls();
  try {
    for (const name of ['radio', 'checkbox', 'file', 'button', 'select', 'textarea']) {
      assert.equal(key(controls[name], 'Enter'), true, name);
    }
    assert.deepEqual(calls, []);
  } finally {
    shell.close();
  }
});

test('Enter while an IME composes (isComposing or keyCode 229) does not submit', () => {
  const { shell, calls, controls } = mountWithControls();
  try {
    assert.equal(key(controls.text, 'Enter', { isComposing: true }), true);
    assert.equal(key(controls.text, 'Enter', { keyCode: 229 }), true);
    assert.deepEqual(calls, []);
    key(controls.text, 'Escape');
    assert.deepEqual(calls, ['cancel']);
  } finally {
    shell.close();
  }
});

test('mountDialog returns a unique id; the title id is derived from it', () => {
  const a = mountDialog({ title: 'A', labels: locales.en });
  const b = mountDialog({ title: 'B', labels: locales.en });
  try {
    assert.notEqual(a.id, b.id);
    assert.equal(a.dialog.getAttribute('aria-labelledby'), `${a.id}-title`);
    assert.equal(document.getElementById(`${a.id}-title`).textContent, 'A');
  } finally {
    a.close();
    b.close();
  }
});

// --- Variables ------------------------------------------------------------------------------------------

test('UI_VARIABLES and contentVariables list the chrome and theme variables', () => {
  assert.ok(UI_VARIABLES.includes('--se-ui-z'));
  assert.ok(UI_VARIABLES.every((n) => n.startsWith('--se-ui-')));
  const content = contentVariables();
  for (const [, name] of THEME_VARIABLES) assert.ok(content.includes(`--se-${name}`), name);
  for (const v of VARIANTS) for (const part of ['bg', 'fg', 'border']) assert.ok(content.includes(`--se-${v}-${part}`));
  assert.equal(new Set([...UI_VARIABLES, ...content]).size, UI_VARIABLES.length + content.length);
});

test("'builtin': the theme reaches the backdrop; setOptions({ theme }) while open restyles it", async () => {
  await withEditor({ theme: { accent: '#e11d48', variants: { success: { bg: '#010203' } } } }, ({ editor, root }) => {
    editor.openDialog('link');
    const b = backdrop();
    assert.equal(b.style.getPropertyValue('--se-accent'), '#e11d48');
    assert.equal(b.style.getPropertyValue('--se-success-bg'), '#010203');
    editor.setOptions({ theme: { text: '#111111' } });
    assert.equal(b.style.getPropertyValue('--se-accent'), '', 'a variable the editor no longer sets is removed');
    assert.equal(b.style.getPropertyValue('--se-success-bg'), '');
    assert.equal(b.style.getPropertyValue('--se-text'), '#111111');
    assert.equal(root.getAttribute('style'), null, 'the root is never written to');
  });
});

test('toolbar: false copies what the root (or an ancestor) sets; --se-ui-z only when a parent sets it', async () => {
  const parent = document.createElement('div');
  document.body.append(parent);
  try {
    await withEditor({ toolbar: false }, ({ editor, root }) => {
      parent.append(root);
      root.setAttribute('style', '--se-ui-bg:#000000; --se-accent:#123456');
      editor.openDialog('link');
      const b = backdrop();
      assert.equal(b.style.getPropertyValue('--se-ui-bg'), '#000000');
      assert.equal(b.style.getPropertyValue('--se-accent'), '#123456');
      assert.equal(b.style.getPropertyValue('--se-ui-z'), '');
      editor.openDialog('link'); // a second dialog replaces the first
      parent.style.setProperty('--se-ui-z', '9000');
      editor.openDialog('link');
      assert.equal(backdrop().style.getPropertyValue('--se-ui-z'), '9000');
      assert.equal(root.getAttribute('style'), '--se-ui-bg:#000000; --se-accent:#123456', 'host elements are not written to');
    });
  } finally {
    parent.remove();
  }
});

test("'builtin' with the real stylesheet: --se-ui-* set on an ancestor of the frame reaches the editor and the dialog", async () => {
  // jsdom applies <style> sheets to getComputedStyle, so the cascade is the one a browser would use.
  const style = document.createElement('style');
  style.textContent = readFileSync(new URL('../styles/smooth-editor.css', import.meta.url), 'utf8');
  document.head.append(style);
  const wrapper = document.createElement('div'); // like Blazor's div.se-editor-root with Class="dark"
  wrapper.className = 'dark';
  document.body.append(wrapper);
  try {
    await withEditor({}, ({ editor, root }) => {
      const frameEl = root.querySelector('.se-editor');
      editor.openDialog('link');
      assert.equal(backdrop().style.getPropertyValue('--se-ui-bg'), '#ffffff', 'the default from :root');
      backdrop().remove();

      wrapper.append(root);
      wrapper.style.setProperty('--se-ui-bg', '#111111');
      assert.equal(getComputedStyle(frameEl).getPropertyValue('--se-ui-bg').trim(), '#111111', 'the frame inherits it');
      editor.openDialog('link');
      assert.equal(backdrop().style.getPropertyValue('--se-ui-bg'), '#111111', 'the dialog copies it');
      assert.equal(backdrop().style.getPropertyValue('--se-ui-border'), '#d0d7de', 'other defaults stay');
    });
  } finally {
    wrapper.remove();
    style.remove();
  }
});

test('copyVariables removes what `from` no longer resolves and ignores missing elements', () => {
  const from = document.createElement('div');
  const to = document.createElement('div');
  document.body.append(from);
  try {
    from.style.setProperty('--se-ui-text', 'red');
    copyVariables(from, to);
    assert.equal(to.style.getPropertyValue('--se-ui-text'), 'red');
    from.style.removeProperty('--se-ui-text');
    copyVariables(from, to);
    assert.equal(to.style.getPropertyValue('--se-ui-text'), '');
    copyVariables(null, to);
    copyVariables(from, null);
  } finally {
    from.remove();
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditor, locales } from '../src/index.js';

const en = locales.en;
const frame = () => new Promise((resolve) => setTimeout(resolve, 40));

/** Creates a built-in-toolbar editor on a root attached to the document; `fn(ctx)`; then cleans up. */
async function withEditor(options, fn) {
  const root = document.createElement('div');
  document.body.append(root);
  const editor = createEditor(root, options);
  const surface = root.querySelector('.ProseMirror');
  const tt = surface.editor;
  const open = () => root.querySelector('[data-se-dialog="link"]').click();
  const backdrop = () => document.querySelector('.se-dialog-backdrop');
  const inputs = () => {
    const [url, text] = backdrop().querySelectorAll('input');
    return { url, text };
  };
  const button = (label) => [...backdrop().querySelectorAll('button')].find((b) => b.textContent === label);
  try {
    await fn({ editor, root, surface, tt, open, backdrop, inputs, button });
  } finally {
    editor.destroy();
    root.remove();
    for (const b of document.querySelectorAll('.se-dialog-backdrop')) b.remove();
    await frame(); // let Tiptap's delayed focus run before the next test
  }
}

const key = (target, k, shiftKey = false, init = {}) =>
  target.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true, ...init }));
const mouse = (target, type) => target.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true }));

test('the toolbar opens an accessible dialog on document.body, URL field focused', async () => {
  await withEditor({ html: '<p>hello</p>' }, ({ open, backdrop, inputs }) => {
    open();
    const b = backdrop();
    assert.ok(b);
    assert.equal(b.parentNode, document.body);
    const dialog = b.querySelector('.se-dialog');
    assert.equal(dialog.getAttribute('role'), 'dialog');
    assert.equal(dialog.getAttribute('aria-modal'), 'true');
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
    assert.equal(title.textContent, en.link);
    assert.equal(title.className, 'se-dialog__title');
    const { url, text } = inputs();
    assert.equal(document.activeElement, url);
    assert.equal(url.type, 'url');
    assert.equal(url.getAttribute('placeholder'), 'https://');
    assert.equal(url.value, '');
    assert.equal(text.type, 'text');
    const spans = [...b.querySelectorAll('.se-field > span')].map((s) => s.textContent);
    assert.deepEqual(spans, [en.linkUrl, en.linkText]);
    assert.equal(b.querySelector('.se-field small').textContent, en.linkHint);
    const foot = [...b.querySelector('.se-dialog__foot').children].map((c) => [c.localName, c.className, c.textContent]);
    assert.deepEqual(foot, [
      ['span', 'se-spacer', ''],
      ['button', 'se-btn', en.cancel],
      ['button', 'se-btn se-btn--primary', en.insert],
    ]);
    const close = b.querySelector('.se-dialog__head button');
    assert.equal(close.getAttribute('aria-label'), en.close);
    assert.equal(close.getAttribute('title'), en.close);
  });
});

test('dialogContainer receives the dialog', async () => {
  const container = document.createElement('section');
  document.body.append(container);
  await withEditor({ dialogContainer: container }, ({ open, backdrop }) => {
    open();
    assert.equal(backdrop().parentNode, container);
  });
  container.remove();
});

test('the href is prefilled when the cursor is in a link', async () => {
  await withEditor({ html: '<p><a href="https://example.com/">site</a></p>' }, ({ tt, open, inputs }) => {
    tt.commands.setTextSelection(3);
    open();
    assert.equal(inputs().url.value, 'https://example.com/');
  });
});

test('insert on an empty selection: with text, and without text (the URL is the text)', async () => {
  await withEditor({ html: '<p>Go </p>' }, ({ editor, tt, open, inputs, button, backdrop }) => {
    tt.commands.setTextSelection(3);
    open();
    inputs().url.value = ' https://example.com/ ';
    inputs().text.value = ' there ';
    button(en.insert).click();
    assert.equal(backdrop(), null);
    assert.equal(editor.getHtml(), '<p>Go<a rel="noopener noreferrer" href="https://example.com/">there</a></p>');

    tt.commands.setTextSelection(1);
    open();
    inputs().url.value = '/about';
    button(en.insert).click();
    assert.equal(
      editor.getHtml(),
      '<p><a rel="noopener noreferrer" href="/about">/about</a>Go<a rel="noopener noreferrer" href="https://example.com/">there</a></p>',
    );
  });
});

test('insert on a selection links it; an empty URL removes the link', async () => {
  await withEditor({ html: '<p>hello</p>' }, ({ editor, tt, open, inputs, button }) => {
    tt.commands.setTextSelection({ from: 1, to: 6 });
    open();
    inputs().url.value = 'mailto:a@b.example';
    inputs().text.value = 'ignored';
    button(en.insert).click();
    assert.equal(editor.getHtml(), '<p><a rel="noopener noreferrer" href="mailto:a@b.example">hello</a></p>');

    tt.commands.setTextSelection(3);
    open();
    assert.equal(inputs().url.value, 'mailto:a@b.example');
    inputs().url.value = '  ';
    button(en.save).click();
    assert.equal(editor.getHtml(), '<p>hello</p>');
  });
});

test('editing an existing link: Remove, Cancel and Save; Save changes the href, Remove unlinks', async () => {
  const html = '<p><a rel="noopener noreferrer" href="https://a.example/">hello</a> world</p>';
  await withEditor({ html }, ({ editor, tt, open, inputs, button, backdrop }) => {
    tt.commands.setTextSelection(3);
    open();
    const foot = [...backdrop().querySelector('.se-dialog__foot').children].map((c) => [c.localName, c.className, c.textContent]);
    assert.deepEqual(foot, [
      ['button', 'se-btn se-btn--danger', en.remove],
      ['span', 'se-spacer', ''],
      ['button', 'se-btn', en.cancel],
      ['button', 'se-btn se-btn--primary', en.save],
    ]);
    assert.equal(button(en.insert), undefined);
    inputs().url.value = '/b';
    button(en.save).click();
    assert.equal(backdrop(), null);
    assert.equal(editor.getHtml(), '<p><a rel="noopener noreferrer" href="/b">hello</a> world</p>');

    tt.commands.setTextSelection(3);
    open();
    button(en.remove).click();
    assert.equal(backdrop(), null);
    assert.equal(editor.getHtml(), '<p>hello world</p>');
  });
});

test('inserting has no Remove button', async () => {
  await withEditor({ html: '<p>hello</p>' }, ({ open, button }) => {
    open();
    assert.equal(button(en.remove), undefined);
    assert.ok(button(en.insert));
  });
});

test('Enter in the URL or text field applies; Enter while composing (IME) does not', async () => {
  await withEditor({ html: '<p>Go </p>' }, ({ editor, tt, open, inputs, backdrop }) => {
    tt.commands.setTextSelection(3);
    open();
    inputs().url.value = '/x';
    assert.equal(key(inputs().url, 'Enter', false, { isComposing: true }), true);
    assert.equal(key(inputs().url, 'Enter', false, { keyCode: 229 }), true);
    assert.ok(backdrop());
    assert.equal(key(inputs().url, 'Enter'), false);
    assert.equal(backdrop(), null);
    assert.equal(editor.getHtml(), '<p>Go<a rel="noopener noreferrer" href="/x">/x</a></p>');

    open();
    inputs().url.value = 'javascript:x';
    key(inputs().text, 'Enter');
    assert.ok(backdrop(), 'an invalid URL keeps the dialog open');
    assert.equal(backdrop().querySelector('.se-error').textContent, en.errorLinkUrl);
  });
});

test('an unsafe URL shows the error and keeps the dialog open', async () => {
  await withEditor({ html: '<p>hello</p>' }, ({ editor, tt, open, inputs, button, backdrop }) => {
    tt.commands.setTextSelection({ from: 1, to: 6 });
    open();
    inputs().url.value = 'javascript:alert(1)';
    button(en.insert).click();
    button(en.insert).click();
    const errors = backdrop().querySelectorAll('.se-error');
    assert.equal(errors.length, 1);
    assert.equal(errors[0].getAttribute('role'), 'alert');
    assert.equal(errors[0].textContent, en.errorLinkUrl);
    assert.equal(errors[0].parentNode.className, 'se-dialog__body');
    assert.equal(editor.getHtml(), '<p>hello</p>');

    // Relabeling while open translates the error too, and keeps the values.
    editor.setOptions({ labels: 'vi' });
    assert.equal(backdrop().querySelector('.se-error').textContent, locales.vi.errorLinkUrl);
    assert.equal(inputs().url.value, 'javascript:alert(1)');
  });
});

test('Esc, the close button, Cancel and a backdrop click close it; focus goes back to the editor', async () => {
  await withEditor({ html: '<p>hello</p>' }, async ({ editor, tt, surface, open, inputs, backdrop, button }) => {
    const closers = [
      () => key(inputs().url, 'Escape'),
      () => backdrop().querySelector('.se-dialog__head button').click(),
      () => button(en.cancel).click(),
      () => {
        const b = backdrop();
        mouse(b, 'mousedown');
        mouse(b, 'click');
      },
    ];
    for (const close of closers) {
      tt.commands.setTextSelection({ from: 2, to: 4 });
      open();
      assert.equal(document.activeElement, inputs().url);
      close();
      assert.equal(backdrop(), null);
      await frame();
      assert.equal(document.activeElement, surface);
      assert.deepEqual([tt.state.selection.from, tt.state.selection.to], [2, 4]);
    }
    assert.equal(editor.getHtml(), '<p>hello</p>');
  });
});

test('clicks inside the dialog, and a drag that ends on the backdrop, do not close it', async () => {
  await withEditor({}, ({ open, inputs, backdrop }) => {
    open();
    const dialog = backdrop().querySelector('.se-dialog');
    mouse(dialog, 'mousedown');
    mouse(dialog, 'click');
    assert.ok(backdrop());
    mouse(inputs().url, 'mousedown');
    mouse(backdrop(), 'click');
    assert.ok(backdrop());
  });
});

test('Tab and Shift+Tab stay inside the dialog', async () => {
  await withEditor({}, ({ backdrop, open, button }) => {
    open();
    const first = backdrop().querySelector('.se-dialog__head button');
    const last = button(en.insert);
    last.focus();
    assert.equal(key(last, 'Tab'), false);
    assert.equal(document.activeElement, first);
    assert.equal(key(first, 'Tab', true), false);
    assert.equal(document.activeElement, last);
    // In the middle, Tab is left to the browser.
    const middle = button(en.cancel);
    middle.focus();
    assert.equal(key(middle, 'Tab'), true);
    assert.equal(document.activeElement, middle);
  });
});

test('labels are text, never markup', async () => {
  const hostile = '<img src=x onerror=alert(1)>';
  await withEditor({ labels: { link: hostile, linkUrl: hostile, insert: hostile, close: hostile } }, ({ backdrop, open }) => {
    open();
    const b = backdrop();
    assert.equal(b.querySelector('img'), null);
    assert.equal(b.querySelector('.se-dialog__title').textContent, hostile);
    assert.equal(b.querySelector('.se-dialog__head button').getAttribute('aria-label'), hostile);
  });
});

test("setOptions({ labels: 'vi' }) while open relabels it and keeps the values", async () => {
  await withEditor({}, ({ editor, open, inputs, backdrop, button }) => {
    open();
    inputs().url.value = 'https://a.example/';
    inputs().text.value = 'A';
    editor.setOptions({ labels: 'vi' });
    const vi = locales.vi;
    assert.equal(backdrop().querySelector('.se-dialog__title').textContent, 'Liên kết');
    assert.deepEqual([...backdrop().querySelectorAll('.se-field > span')].map((s) => s.textContent), [vi.linkUrl, vi.linkText]);
    assert.ok(button(vi.insert) && button(vi.cancel));
    assert.equal(backdrop().querySelector('.se-dialog__head button').getAttribute('title'), vi.close);
    assert.equal(inputs().url.value, 'https://a.example/');
    assert.equal(inputs().text.value, 'A');
  });
});

test('readOnly and destroy close an open dialog', async () => {
  await withEditor({}, ({ editor, open, backdrop }) => {
    open();
    assert.ok(backdrop());
    editor.setOptions({ readOnly: true });
    assert.equal(backdrop(), null);
    editor.setOptions({ readOnly: false });
    open();
    assert.ok(backdrop());
    editor.destroy();
    assert.equal(backdrop(), null);
  });
});

test('two editors: each dialog applies to its own editor, ids are unique', async () => {
  await withEditor({ html: '<p>one</p>' }, async (a) => {
    await withEditor({ html: '<p>two</p>' }, async (b) => {
      a.tt.commands.setTextSelection({ from: 1, to: 4 });
      a.open();
      const firstId = a.backdrop().querySelector('.se-dialog').getAttribute('aria-labelledby');
      a.button(en.cancel).click();
      b.tt.commands.setTextSelection({ from: 1, to: 4 });
      b.open();
      assert.notEqual(b.backdrop().querySelector('.se-dialog').getAttribute('aria-labelledby'), firstId);
      b.inputs().url.value = '/two';
      b.button(en.insert).click();
      assert.equal(a.editor.getHtml(), '<p>one</p>');
      assert.equal(b.editor.getHtml(), '<p><a rel="noopener noreferrer" href="/two">two</a></p>');
    });
  });
});

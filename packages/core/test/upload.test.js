import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locales } from '../src/index.js';
import { formatLabel } from '../src/labels.js';
import { MAX_FILES, altFromFileName } from '../src/ui/dialogs/upload.js';
import { FIXTURES } from './fixtures.js';
import { backdrop, button, errors, key, type, withEditor } from './dialog-helpers.js';

const en = locales.en;

/** Lets pending promises and timers run. */
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

const file = (name, size = 1) => new File([new Uint8Array(size)], name, { type: 'image/png' });

/** An uploadImage stub that records its calls and answers with `answer(file)` (a value or a promise). */
function stub(answer = (f) => `/uploads/${f.name}`) {
  const calls = [];
  const fn = (f, options) => {
    calls.push({ file: f, signal: options?.signal });
    return answer(f);
  };
  return { fn, calls };
}

/** An uploadImage stub whose calls wait until the test resolves them. */
function deferred() {
  const calls = [];
  const fn = (f, { signal }) => new Promise((resolve, reject) => calls.push({ file: f, signal, resolve, reject }));
  return { fn, calls };
}

const fileInput = () => backdrop()?.querySelector('input[type=file]') ?? null;
const uploadButton = () => [...backdrop().querySelectorAll('.se-upload button')].find((b) => b.textContent === en.upload || b.textContent === en.uploading);
const saveButton = () => backdrop().querySelector('.se-btn--primary');
const rowValues = () =>
  [...backdrop().querySelectorAll('.se-items > .se-item')].map((r) => [...r.querySelectorAll('.se-item__fields input')].map((i) => i.value));

/** Picks `files` in the open file input (as the browser would) and fires `change`. */
function pick(files) {
  const input = fileInput();
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
}

test('altFromFileName drops the last extension and turns - and _ into spaces', () => {
  assert.equal(altFromFileName('a-b_c.png'), 'a b c');
  assert.equal(altFromFileName('a.b.png'), 'a.b');
  assert.equal(altFromFileName('.png'), '');
  assert.equal(altFromFileName('photo'), 'photo');
  assert.equal(MAX_FILES, 20);
});

test('no uploadImage: no Upload button; setOptions turns it on and off for the next dialog', async () => {
  await withEditor({ html: '<p>x</p>' }, ({ editor, toolbarButton }) => {
    toolbarButton('imageGrid').click();
    assert.deepEqual([...backdrop().querySelectorAll('.se-upload button')].map((b) => b.textContent), [en.addImage]);
    editor.setOptions({ uploadImage: async () => '/a.png' });
    toolbarButton('media').click();
    assert.ok(uploadButton());
    assert.equal(uploadButton().parentNode.className, 'se-upload');
    editor.setOptions({ uploadImage: null });
    toolbarButton('media').click();
    assert.equal(backdrop().querySelector('.se-upload'), null);
  });
});

test('Upload appends a hidden file input and clicks it; Uploading shows only after change, Save and Enter wait', async () => {
  const up = deferred();
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ editor, toolbarButton }) => {
    toolbarButton('slider').click();
    let clicked = null;
    const onClick = (e) => {
      if (e.target.type === 'file') clicked = e.target;
    };
    document.addEventListener('click', onClick, true);
    uploadButton().click();
    document.removeEventListener('click', onClick, true);
    const input = fileInput();
    assert.equal(clicked, input);
    assert.equal(input.hidden, true);
    assert.equal(input.getAttribute('accept'), 'image/*');
    assert.equal(input.multiple, true);
    assert.equal(input.parentNode, backdrop().querySelector('.se-dialog__body'));
    assert.equal(uploadButton().textContent, en.upload, 'not while the picker is open');
    assert.equal(saveButton().disabled, false);

    button(en.insert).click(); // shows errorNoImages
    assert.deepEqual(errors(), [en.errorNoImages]);
    pick([file('a-b_c.png')]);
    assert.equal(fileInput(), null, 'the input is removed');
    assert.equal(uploadButton().textContent, en.uploading);
    assert.equal(uploadButton().disabled, true);
    assert.equal(saveButton().disabled, true);
    assert.deepEqual(errors(), [], 'errors are cleared when the upload starts');
    const url = backdrop().querySelector('.se-item input[type=url]');
    key(url, 'Enter');
    assert.ok(backdrop(), 'Enter does not save while uploading');
    editor.setOptions({ labels: 'vi' });
    assert.equal(uploadButton(), undefined);
    assert.equal(backdrop().querySelector('.se-upload button:last-child').textContent, locales.vi.uploading);
    editor.setOptions({ labels: 'en' });

    assert.equal(up.calls.length, 1);
    up.calls[0].resolve('/uploads/abc.png');
    await settle();
    assert.equal(uploadButton().textContent, en.upload);
    assert.equal(saveButton().disabled, false);
    assert.deepEqual(rowValues(), [['/uploads/abc.png', 'a b c', '']], 'the blank row went');
    assert.equal(backdrop().querySelector('.se-item img.se-item__thumb').getAttribute('src'), '/uploads/abc.png');
    button(en.insert).click();
    assert.equal(backdrop(), null);
    assert.match(editor.getHtml(), /<img src="\/uploads\/abc.png" alt="a b c" loading="lazy">/);
  });
});

test('the image grid input is multiple; blank rows stay when every file fails', async () => {
  const up = stub(() => null);
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ toolbarButton }) => {
    toolbarButton('imageGrid').click();
    uploadButton().click();
    assert.equal(fileInput().multiple, true);
    pick([file('one.png'), file('two.png')]);
    await settle();
    assert.deepEqual(rowValues(), [['', '', '']]);
    assert.deepEqual(errors(), [formatLabel(en.errorUpload, 'one.png'), formatLabel(en.errorUpload, 'two.png')]);
  });
});

test('25 files: 20 uploads, 20 rows and one errorTooManyFiles', async () => {
  const up = stub();
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ toolbarButton }) => {
    toolbarButton('imageGrid').click();
    uploadButton().click();
    pick(Array.from({ length: 25 }, (_, i) => file(`f${i}.png`)));
    await settle();
    assert.equal(up.calls.length, 20);
    assert.deepEqual(up.calls.map((c) => c.file.name), Array.from({ length: 20 }, (_, i) => `f${i}.png`));
    assert.equal(rowValues().length, 20);
    assert.deepEqual(errors(), [formatLabel(en.errorTooManyFiles, 20)]);
  });
});

test('a file above maxUploadBytes fails without a call; bad answers are upload errors', async () => {
  const answers = {
    'throw.png': () => {
      throw new Error('boom');
    },
    'reject.png': () => Promise.reject(new Error('no')),
    'null.png': () => null,
    'number.png': () => 42,
    'blob.png': () => 'blob:https://localhost/1',
    'data.png': () => 'data:image/png;base64,AAAA',
    'proto.png': () => '//cdn.example.com/x.png',
    'ok.png': () => ' /uploads/ok.png ',
  };
  const up = stub((f) => answers[f.name]());
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn, maxUploadBytes: 100 }, async ({ toolbarButton }) => {
    toolbarButton('imageGrid').click();
    uploadButton().click();
    pick([file('big.png', 101), ...Object.keys(answers).map((n) => file(n))]);
    await settle();
    assert.ok(!up.calls.some((c) => c.file.name === 'big.png'));
    assert.equal(up.calls.length, Object.keys(answers).length);
    assert.deepEqual(
      errors(),
      ['big.png', 'throw.png', 'reject.png', 'null.png', 'number.png', 'blob.png', 'data.png', 'proto.png'].map((n) =>
        formatLabel(en.errorUpload, n),
      ),
    );
    assert.deepEqual(rowValues(), [['/uploads/ok.png', 'ok', '']]);
  });
});

test('media: one file, not multiple; the alt text is filled only when blank; a failure is an error', async () => {
  const up = stub((f) => (f.name === 'bad.png' ? null : `/uploads/${f.name}`));
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ toolbarButton }) => {
    toolbarButton('media').click();
    uploadButton().click();
    assert.equal(fileInput().multiple, false);
    pick([file('my-photo.png'), file('second.png')]);
    await settle();
    assert.equal(up.calls.length, 1);
    const [src, alt] = backdrop().querySelectorAll('.se-item__fields input');
    assert.equal(src.value, '/uploads/my-photo.png');
    assert.equal(alt.value, 'my photo');
    assert.equal(backdrop().querySelector('img.se-item__thumb').getAttribute('src'), '/uploads/my-photo.png');
    type(alt, 'Mine');
    uploadButton().click();
    pick([file('other_one.png')]);
    await settle();
    assert.equal(src.value, '/uploads/other_one.png');
    assert.equal(alt.value, 'Mine');
    uploadButton().click();
    pick([file('bad.png')]);
    await settle();
    assert.deepEqual(errors(), [formatLabel(en.errorUpload, 'bad.png')]);
    assert.equal(src.value, '/uploads/other_one.png');
  });
});

test('cancelling the picker changes nothing and removes the input; Upload still works', async () => {
  const up = stub();
  await withEditor({ html: FIXTURES.imageGrid, uploadImage: up.fn }, async ({ tt, toolbarButton }) => {
    tt.commands.setNodeSelection(0);
    toolbarButton('imageGrid').click();
    const before = rowValues();
    uploadButton().click();
    fileInput().dispatchEvent(new window.Event('cancel'));
    await settle();
    assert.equal(fileInput(), null);
    assert.deepEqual(rowValues(), before);
    assert.equal(uploadButton().textContent, en.upload);
    assert.equal(up.calls.length, 0);
    uploadButton().click();
    pick([file('x.png')]);
    await settle();
    assert.equal(rowValues().length, 3);
  });
});

test('a second pick supersedes the first (picker dismissed without a cancel event)', async () => {
  const up = stub();
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ toolbarButton }) => {
    toolbarButton('imageGrid').click();
    uploadButton().click();
    const first = fileInput();
    uploadButton().click();
    assert.equal(first.isConnected, false);
    assert.equal(backdrop().querySelectorAll('input[type=file]').length, 1);
    pick([file('b.png')]);
    await settle();
    assert.deepEqual(rowValues(), [['/uploads/b.png', 'b', '']]);
  });
});

test('Cancel during an upload: the signal aborts, later results are ignored, nothing throws', async () => {
  const up = deferred();
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ editor, toolbarButton }) => {
    toolbarButton('imageGrid').click();
    uploadButton().click();
    pick([file('a.png'), file('b.png')]);
    assert.equal(up.calls.length, 1);
    const { signal } = up.calls[0];
    button(en.cancel).click();
    assert.equal(backdrop(), null);
    assert.equal(signal.aborted, true);
    up.calls[0].resolve('/uploads/a.png');
    await settle();
    assert.equal(up.calls.length, 1, 'the next file is not uploaded');
    assert.equal(editor.getHtml(), '<p>x</p>');
    // The next dialog starts clean.
    toolbarButton('imageGrid').click();
    assert.deepEqual(rowValues(), [['', '', '']]);
    assert.equal(uploadButton().disabled, false);
  });
});

test('destroy() during an upload: the signal aborts and nothing throws', async () => {
  const up = deferred();
  const root = document.createElement('div');
  document.body.append(root);
  const { createEditor } = await import('../src/index.js');
  const editor = createEditor(root, { html: '<p>x</p>', uploadImage: up.fn });
  root.querySelector('[data-se-dialog="media"]').click();
  uploadButton().click();
  pick([file('a.png')]);
  editor.destroy();
  assert.equal(up.calls[0].signal.aborted, true);
  assert.equal(document.querySelector('.se-dialog-backdrop'), null);
  up.calls[0].resolve('/uploads/a.png');
  await settle();
  root.remove();
});

test('focus during an upload: it moves from the Upload button to the dialog (Esc still cancels) and comes back', async () => {
  const up = deferred();
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ toolbarButton }) => {
    toolbarButton('media').click();
    const dialog = backdrop().querySelector('.se-dialog');
    assert.equal(dialog.getAttribute('tabindex'), '-1');
    const upload = uploadButton();
    upload.focus();
    upload.click();
    assert.equal(document.activeElement, upload, 'nothing moves while the picker is open');
    pick([file('a.png')]);
    assert.equal(upload.disabled, true);
    assert.equal(document.activeElement, dialog, 'not left on the disabled button');
    up.calls[0].resolve('/uploads/a.png');
    await settle();
    assert.equal(upload.disabled, false);
    assert.equal(document.activeElement, upload, 'back on the Upload button');

    // Focus the user moved elsewhere during the upload stays there.
    const alt = backdrop().querySelector('.se-item input[type=text]');
    upload.focus();
    upload.click();
    pick([file('b.png')]);
    assert.equal(document.activeElement, dialog);
    alt.focus();
    up.calls[1].resolve('/uploads/b.png');
    await settle();
    assert.equal(document.activeElement, alt);

    // Esc on the dialog (where focus is during an upload) cancels and aborts the upload.
    upload.focus();
    upload.click();
    pick([file('c.png')]);
    assert.equal(document.activeElement, dialog);
    key(document.activeElement, 'Escape');
    assert.equal(backdrop(), null);
    assert.equal(up.calls[2].signal.aborted, true);
  });
});

test('focus during an upload: focus on Save moves to the dialog too; focus elsewhere is not touched', async () => {
  const up = deferred();
  await withEditor({ html: '<p>x</p>', uploadImage: up.fn }, async ({ toolbarButton }) => {
    toolbarButton('imageGrid').click();
    const dialog = backdrop().querySelector('.se-dialog');
    uploadButton().click();
    saveButton().focus(); // e.g. the picker returned after the user tabbed on
    pick([file('a.png')]);
    assert.equal(saveButton().disabled, true);
    assert.equal(document.activeElement, dialog);
    up.calls[0].resolve('/uploads/a.png');
    await settle();
    assert.equal(document.activeElement, uploadButton(), 'restored to the Upload button');

    const url = backdrop().querySelector('.se-item input[type=url]');
    uploadButton().click();
    url.focus();
    pick([file('b.png')]);
    assert.equal(document.activeElement, url, 'an enabled field keeps focus');
    up.calls[1].resolve('/uploads/b.png');
    await settle();
    assert.equal(document.activeElement, url);
  });
});

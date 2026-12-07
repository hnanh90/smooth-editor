import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as adapter from '../src/blazor-adapter.js';
import { createEditor, locales } from '../src/index.js';
import { formatLabel } from '../src/labels.js';
import { FIXTURES } from './fixtures.js';

const { create, getHtml, setHtml, setOptions, uploadResult, focus, dispose } = adapter;
const decoder = new TextDecoder();
const read = (id) => decoder.decode(getHtml(id));
const en = locales.en;

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

/** Records the .NET calls, like DotNetObjectReference.invokeMethodAsync. */
function dotnetStub() {
  const calls = [];
  return {
    calls,
    invokeMethodAsync: (name, ...args) => {
      calls.push([name, ...args]);
      return Promise.resolve();
    },
  };
}

/** What SmoothEditor.razor renders: the wrapper, the empty mount and the two hidden InputFiles. */
function blazorMarkup() {
  const wrapper = document.createElement('div');
  wrapper.className = 'se-editor-root';
  wrapper.setAttribute('style', '--se-min-height:300px;');
  wrapper.innerHTML =
    '<div class="se-editor-root__mount"></div>' +
    '<input type="file" multiple accept="image/*" hidden tabindex="-1">' +
    '<input type="file" accept="image/*" hidden tabindex="-1">';
  const [mount, images, image] = wrapper.children;
  return { wrapper, mount, images, image };
}

/** Creates an adapter editor in Blazor-like markup attached to the document; `fn(ctx)`; then disposes it. */
async function withAdapter(options, fn, { inputs = true } = {}) {
  const { wrapper, mount, images, image } = blazorMarkup();
  document.body.append(wrapper);
  const dotnet = dotnetStub();
  const id = create(mount, options, dotnet, inputs ? images : null, inputs ? image : null);
  try {
    return await fn({ id, wrapper, mount, images, image, dotnet, tt: mount.querySelector('.ProseMirror').editor });
  } finally {
    dispose(id);
    wrapper.remove();
    for (const b of document.querySelectorAll('.se-dialog-backdrop')) b.remove();
  }
}

const backdrop = () => document.querySelector('.se-dialog-backdrop');
const uploadButton = () => [...(backdrop()?.querySelectorAll('.se-upload button') ?? [])].find((b) => b.textContent !== en.addImage);
const rowValues = () =>
  [...backdrop().querySelectorAll('.se-items > .se-item')].map((r) => [...r.querySelectorAll('.se-item__fields input')].map((i) => i.value));
const errorTexts = () => [...backdrop().querySelectorAll('.se-dialog__body > p.se-error')].map((p) => p.textContent);

/** Picks files in a hidden InputFile as the browser would: Blazor's input gets a change event. */
function pickIn(input, names) {
  Object.defineProperty(input, 'files', { value: names.map((n) => new File(['x'], n)), configurable: true });
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
}

const GRID = '<p>ab</p>' + FIXTURES.imageGrid;

test('exports exactly the interop functions SmoothEditor.razor.cs calls', () => {
  assert.deepEqual(Object.keys(adapter).sort(), ['create', 'dispose', 'focus', 'getHtml', 'setHtml', 'setOptions', 'uploadResult']);
});

test('create builds the frame with the toolbar inside the mount; Blazor-rendered elements are untouched', async () => {
  await withAdapter({ html: '<p>x</p>', theme: { accent: '#e11d48' } }, ({ wrapper, mount, images, image }) => {
    assert.equal(mount.children.length, 1);
    const frame = mount.firstElementChild;
    assert.equal(frame.className, 'se-editor');
    assert.deepEqual([...frame.children].map((c) => c.className), ['se-toolbar', 'se-editor__host']);
    assert.equal(frame.style.getPropertyValue('--se-min-height'), '', 'the wrapper sets it; the frame inherits it');
    assert.equal(frame.style.getPropertyValue('--se-accent'), '#e11d48', 'the theme goes on the frame');
    assert.deepEqual(mount.getAttributeNames(), ['class']);
    assert.equal(wrapper.getAttribute('style'), '--se-min-height:300px;');
    assert.deepEqual([...wrapper.children], [mount, images, image]);
    for (const input of [images, image]) assert.deepEqual(input.getAttributeNames().sort(), input === images ? ['accept', 'hidden', 'multiple', 'tabindex', 'type'] : ['accept', 'hidden', 'tabindex', 'type']);
  });
});

test('create returns increasing ids', () => {
  const dotnet = dotnetStub();
  const a = create(document.createElement('div'), {}, dotnet, null, null);
  const b = create(document.createElement('div'), {}, dotnet, null, null);
  assert.ok(Number.isInteger(a) && b > a);
  dispose(a);
  dispose(b);
});

for (const mode of ['classes', 'inline']) {
  test(`getHtml bytes equal the core's output for every fixture (${mode})`, async () => {
    for (const [name, html] of Object.entries(FIXTURES)) {
      const core = createEditor(document.createElement('div'), { html, outputMode: mode, toolbar: false });
      const expected = core.getHtml();
      core.destroy();
      await withAdapter({ html, outputMode: mode }, ({ id }) => {
        const bytes = getHtml(id);
        assert.ok(bytes instanceof Uint8Array);
        assert.equal(decoder.decode(bytes), expected, name);
      });
    }
  });
}

test('debounce maps to changeDelay; blur notifies at once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await withAdapter({ html: '', debounce: 1000 }, ({ dotnet, tt, mount }) => {
    tt.commands.insertContent('a');
    t.mock.timers.tick(999);
    assert.deepEqual(dotnet.calls, []);
    t.mock.timers.tick(1);
    assert.deepEqual(dotnet.calls, [['NotifyChanged']]);
    tt.commands.insertContent('b');
    mount.querySelector('.ProseMirror').dispatchEvent(new FocusEvent('blur'));
    assert.deepEqual(dotnet.calls, [['NotifyChanged'], ['NotifyChanged']]);
  });
});

test('toolbar and Edit buttons open the built-in dialogs on document.body; nothing is sent to .NET', async () => {
  await withAdapter({ html: GRID }, ({ id, mount, dotnet }) => {
    mount.querySelector('[data-se-dialog="badge"]').click();
    assert.equal(backdrop().parentNode, document.body);
    assert.equal(backdrop().querySelector('.se-dialog__title').textContent, en.badge);
    backdrop().querySelector('.se-dialog__foot .se-btn:not(.se-btn--primary)').click();
    mount.querySelector('.se-node__edit').click();
    assert.equal(backdrop().querySelector('.se-dialog__title').textContent, en.imageGrid);
    assert.equal(rowValues().length, 2);
    assert.deepEqual(dotnet.calls, []);
    // Saving goes straight into the editor.
    [...backdrop().querySelectorAll('button')].find((b) => b.textContent === en.save).click();
    assert.equal(read(id), GRID);
  });
});

test("setOptions(id, { labels: 'vi' }) relabels the toolbar; a full label object (what C# sends) reaches the node views", async () => {
  await withAdapter({ html: '<div class="se-image-grid" data-columns="3"></div>' }, ({ id, mount }) => {
    setOptions(id, { labels: 'vi' });
    assert.equal(mount.querySelector('.se-toolbar').getAttribute('aria-label'), locales.vi.toolbar);
    setOptions(id, { labels: { ...locales.vi }, placeholder: 'Viết…' });
    assert.equal(mount.querySelector('.se-node__empty').textContent, formatLabel(locales.vi.imageGridEmpty, locales.vi.edit));
    assert.equal(mount.querySelector('.se-node__edit').textContent, locales.vi.edit);
  });
});

test('setOptions(readOnly) does not call NotifyChanged; it hides the toolbar', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await withAdapter({ html: '<p>x</p>' }, ({ id, dotnet, mount }) => {
    setOptions(id, { readOnly: true });
    assert.equal(mount.querySelector('.se-toolbar').hidden, true);
    setOptions(id, { outputMode: 'inline', readOnly: false });
    t.mock.timers.tick(1000);
    assert.deepEqual(dotnet.calls, []);
    assert.match(read(id), /style="/);
  });
});

for (const [name, html] of [['callout', FIXTURES.callout], ['table', FIXTURES.table]]) {
  test(`setOptions does not call NotifyChanged for a document ending in a ${name}`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await withAdapter({ html }, ({ id, dotnet }) => {
      setOptions(id, { outputMode: 'inline', theme: null });
      setOptions(id, { outputMode: 'classes', readOnly: true });
      setOptions(id, { readOnly: false });
      setOptions(id, { labels: { edit: 'Sửa' }, placeholder: 'X', blocks: ['table', 'callout'], requireAltText: false, upload: false });
      t.mock.timers.tick(1000);
      assert.deepEqual(dotnet.calls, []);
      assert.equal(read(id), html);
    });
  });
}

// --- Upload bridge --------------------------------------------------------------------------------------

test('no upload option, or no inputs: no Upload button; setOptions({ upload }) toggles it for the next dialog', async () => {
  await withAdapter({ html: '<p>x</p>' }, ({ id, mount }) => {
    mount.querySelector('[data-se-dialog="imageGrid"]').click();
    assert.equal(uploadButton(), undefined);
    setOptions(id, { upload: true });
    mount.querySelector('[data-se-dialog="imageGrid"]').click();
    assert.equal(uploadButton().textContent, en.upload);
    setOptions(id, { upload: false });
    mount.querySelector('[data-se-dialog="media"]').click();
    assert.equal(uploadButton(), undefined);
  });
  await withAdapter({ html: '<p>x</p>', upload: true }, ({ mount }) => {
    mount.querySelector('[data-se-dialog="imageGrid"]').click();
    assert.equal(uploadButton(), undefined);
  }, { inputs: false });
});

test('Upload: BeginUpload(token, 20) goes out before the multiple input is clicked; results come back by token', async () => {
  await withAdapter({ html: '<p>x</p>', upload: true }, async ({ id, mount, images, image, dotnet }) => {
    mount.querySelector('[data-se-dialog="imageGrid"]').click();
    const seen = [];
    const onClick = () => seen.push(dotnet.calls.map((c) => c[0]).join(','));
    images.addEventListener('click', onClick);
    image.addEventListener('click', () => seen.push('single input'));
    uploadButton().click();
    images.removeEventListener('click', onClick);
    assert.deepEqual(seen, ['BeginUpload'], 'BeginUpload was sent before the click');
    const [, token, max] = dotnet.calls[0];
    assert.equal(dotnet.calls[0][0], 'BeginUpload');
    assert.equal(max, 20);
    assert.equal(uploadButton().textContent, en.upload, 'not while the picker is open');

    pickIn(images, ['a-b.png', 'x.png']);
    assert.equal(uploadButton().textContent, en.uploading);
    assert.equal(backdrop().querySelector('.se-btn--primary').disabled, true);

    uploadResult(id, token - 1, [{ name: 'old.png', url: '/u/old.png' }], 1); // stale
    uploadResult(id, token, [{ name: 'a-b.png', url: '/u/1.png' }, { name: 'x.png', url: null }], 2);
    await settle();
    assert.deepEqual(rowValues(), [['/u/1.png', 'a b', '']]);
    assert.deepEqual(errorTexts(), [formatLabel(en.errorUpload, 'x.png')]);
    assert.equal(uploadButton().textContent, en.upload);
    assert.equal(backdrop().querySelector('.se-btn--primary').disabled, false);

    uploadResult(id, token, [{ name: 'again.png', url: '/u/2.png' }], 1); // already delivered
    await settle();
    assert.equal(rowValues().length, 1);
    assert.deepEqual(dotnet.calls.map((c) => c[0]), ['BeginUpload']);
  });
});

test('an empty result (Blazor reports a cancelled picker as zero files) changes nothing', async () => {
  await withAdapter({ html: '<p>x</p>', upload: true }, async ({ id, mount, dotnet }) => {
    mount.querySelector('[data-se-dialog="imageGrid"]').click();
    uploadButton().click();
    const [, token] = dotnet.calls[0];
    uploadResult(id, token, [], 0);
    await settle();
    assert.deepEqual(rowValues(), [['', '', '']]);
    assert.deepEqual(errorTexts(), []);
    assert.equal(uploadButton().disabled, false);
  });
});

test('cancel on the input sends CancelUpload and changes nothing; Upload works again', async () => {
  await withAdapter({ html: '<p>x</p>', upload: true }, async ({ id, mount, images, dotnet }) => {
    mount.querySelector('[data-se-dialog="slider"]').click();
    uploadButton().click();
    const [, token] = dotnet.calls[0];
    images.dispatchEvent(new window.Event('cancel'));
    await settle();
    assert.deepEqual(dotnet.calls[1], ['CancelUpload', token]);
    assert.deepEqual(rowValues(), [['', '', '']]);
    uploadResult(id, token, [{ name: 'late.png', url: '/u/late.png' }], 1);
    await settle();
    assert.deepEqual(rowValues(), [['', '', '']]);
    uploadButton().click();
    assert.equal(dotnet.calls[2][0], 'BeginUpload');
    assert.ok(dotnet.calls[2][1] > token, 'a new token per pick');
  });
});

test('closing the dialog while an upload is pending sends CancelUpload; a late result is ignored', async () => {
  await withAdapter({ html: '<p>x</p>', upload: true }, async ({ id, mount, images, dotnet }) => {
    mount.querySelector('[data-se-dialog="imageGrid"]').click();
    uploadButton().click();
    const [, token] = dotnet.calls[0];
    pickIn(images, ['a.png']);
    backdrop().querySelector('.se-dialog__head button').click();
    assert.equal(backdrop(), null);
    assert.deepEqual(dotnet.calls[1], ['CancelUpload', token]);
    uploadResult(id, token, [{ name: 'a.png', url: '/u/a.png' }], 1);
    await settle();
    assert.equal(read(id), '<p>x</p>');
  });
});

test('media uses the single input with max 1', async () => {
  await withAdapter({ html: '<p>x</p>', upload: true }, async ({ id, mount, images, image, dotnet }) => {
    mount.querySelector('[data-se-dialog="media"]').click();
    let clicked = null;
    images.addEventListener('click', () => (clicked = 'images'));
    image.addEventListener('click', () => (clicked = 'image'));
    uploadButton().click();
    assert.equal(clicked, 'image');
    const [name, token, max] = dotnet.calls[0];
    assert.deepEqual([name, max], ['BeginUpload', 1]);
    pickIn(image, ['my-photo.png']);
    uploadResult(id, token, [{ name: 'my-photo.png', url: '/u/p.png' }], 1);
    await settle();
    const [src, alt] = backdrop().querySelectorAll('.se-item__fields input');
    assert.deepEqual([src.value, alt.value], ['/u/p.png', 'my photo']);
  });
});

test('uploadResult after dispose or for an unknown id is a no-op', async () => {
  const { wrapper, mount, images, image } = blazorMarkup();
  document.body.append(wrapper);
  const dotnet = dotnetStub();
  const id = create(mount, { html: '<p>x</p>', upload: true }, dotnet, images, image);
  mount.querySelector('[data-se-dialog="imageGrid"]').click();
  uploadButton().click();
  const [, token] = dotnet.calls[0];
  dispose(id);
  assert.equal(backdrop(), null);
  uploadResult(id, token, [{ name: 'a.png', url: '/u/a.png' }], 1);
  uploadResult(9999, 1, [], 0);
  await settle();
  wrapper.remove();
});

test('setHtml and focus work; unknown ids are no-ops; dispose twice is fine', async () => {
  await withAdapter({ html: '<p>x</p>' }, ({ id }) => {
    setHtml(id, '<p>y</p>');
    assert.equal(read(id), '<p>y</p>');
    focus(id);
  });
  const id = create(document.createElement('div'), {}, dotnetStub(), null, null);
  dispose(id);
  dispose(id);
  assert.equal(read(id), '');
  for (const fn of [setHtml, setOptions, focus]) fn(9999, {});
  setOptions(9999, null);
  assert.equal(read(9999), '');
});

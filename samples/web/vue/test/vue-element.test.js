// Vue 3 against the real <smooth-editor> (@hnanh90/smooth-editor/element, built in packages/core/dist): what the README's Vue
// section promises and what it warns about. Templates are compiled at runtime with app.config.compilerOptions.isCustomElement
// set explicitly, as the SFC build does with the option in vite.config.ts. Cases that need the element undefined at
// first (late registration, hydration before the element script) run in a separate process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp, createSSRApp, nextTick, ref, watch } from 'vue';
import { compileTemplate, parse } from 'vue/compiler-sfc';
import { renderToString } from 'vue/server-renderer';

const sample = fileURLToPath(new URL('../', import.meta.url));
const dist = new URL('../../../../packages/core/dist/', import.meta.url);
const skip = existsSync(fileURLToPath(new URL('element.js', dist))) ? false : 'packages/core/dist is missing: run `npm run build` first';
// As main.ts: the element is registered before any app mounts.
if (!skip) await import('@hnanh90/smooth-editor/element');

const isCustomElement = (tag) => tag === 'smooth-editor';
const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
/** The Tiptap editor inside an element (tests only). */
const tiptap = (el) => el.querySelector('.ProseMirror').editor;
/** Types `text` at the end of the last text block, as the user would. */
function type(el, text) {
  const ed = tiptap(el);
  ed.commands.insertContentAt(ed.state.doc.content.size - 1, text);
}

/** Mounts a runtime-compiled app on a fresh container; `setup` returns the state. Warnings are collected. */
function mount(template, setup, options = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const app = (options.ssr ? createSSRApp : createApp)({ template, setup, ...options.component });
  app.config.compilerOptions.isCustomElement = isCustomElement;
  const warnings = [];
  app.config.warnHandler = (msg) => warnings.push(msg);
  if (options.html !== undefined) container.innerHTML = options.html;
  const vm = app.mount(container);
  return {
    vm,
    container,
    warnings,
    unmount() {
      app.unmount();
      container.remove();
    },
  };
}

/** Runs `code` (an ES module) in a child process with test/setup.js and returns what it printed as JSON. */
function child(code) {
  const setup = new URL('./setup.js', import.meta.url).href;
  const result = spawnSync(process.execPath, ['--import', setup, '--input-type=module', '-e', code], {
    cwd: sample,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout.trim().split('\n').at(-1));
}

// --- Compiling --------------------------------------------------------------------------------------------

test('SFC compile: without isCustomElement, v-model is a component v-model; with it, vModelText', () => {
  const source = '<smooth-editor v-model="html" />';
  const plain = compileTemplate({ source, filename: 'A.vue', id: 'a' }).code;
  assert.match(plain, /resolveComponent\("smooth-editor"\)/);
  assert.match(plain, /\bmodelValue: _ctx\.html/, 'a modelValue prop, which the element does not have');
  assert.doesNotMatch(plain, /vModelText/);
  const custom = compileTemplate({ source, filename: 'A.vue', id: 'a', compilerOptions: { isCustomElement } }).code;
  assert.match(custom, /vModelText/);
  assert.doesNotMatch(custom, /resolveComponent|\bmodelValue:/);
});

test("the sample's vite.config.ts compiles v-model on <smooth-editor> in every SFC to vModelText", async () => {
  const { default: config } = await import('../vite.config.ts');
  const vue = config.plugins.flat().find((p) => p?.name === 'vite:vue');
  const { compilerOptions } = vue.api.options.template;
  assert.equal(compilerOptions.isCustomElement('smooth-editor'), true);
  assert.equal(compilerOptions.isCustomElement('smooth-editors'), false);
  for (const name of ['App.vue', 'ElementTab.vue']) {
    const filename = fileURLToPath(new URL(`../src/${name}`, import.meta.url));
    const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename });
    const { code } = compileTemplate({ source: descriptor.template.content, filename, id: name, compilerOptions });
    assert.match(code, /vModelText/, name);
    assert.doesNotMatch(code, /resolveComponent\("smooth-editor"\)/, name);
  }
});

test("Vue's runtime compiler treats a defined element as custom by itself (in-browser templates hide a missing option)", { skip }, () => {
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp({ template: '<smooth-editor v-model="html" />', data: () => ({ html: '<p>Auto</p>' }) });
  app.mount(container);
  try {
    assert.equal(container.querySelector('smooth-editor').value, '<p>Auto</p>');
  } finally {
    app.unmount();
    container.remove();
  }
});

// --- v-model --------------------------------------------------------------------------------------------

test('v-model: an edit updates the model after change-delay; a model change replaces the content with no event', { skip }, async () => {
  const html = ref('<p>Hello</p>');
  const inputs = [];
  const { container, warnings, unmount } = mount(
    '<smooth-editor change-delay="0" v-model="html" @input="inputs.push($event.detail.html)" />',
    () => ({ html, inputs }),
  );
  try {
    const el = container.querySelector('smooth-editor');
    assert.equal(el.value, '<p>Hello</p>');
    assert.equal(el.getAttribute('value'), null, 'v-model sets the property, not the default value');
    type(el, ' world');
    assert.equal(html.value, '<p>Hello</p>', 'debounced');
    await sleep();
    assert.equal(html.value, '<p>Hello world</p>');
    assert.deepEqual(inputs, ['<p>Hello world</p>']);
    html.value = '<h2>Replaced</h2>';
    await nextTick();
    assert.equal(el.value, '<h2>Replaced</h2>');
    await sleep(5);
    assert.deepEqual(inputs, ['<p>Hello world</p>'], 'no event for a model change');
    assert.deepEqual(warnings, []);
  } finally {
    unmount();
  }
});

test('v-model: a re-render while a change is inside the debounce keeps the content and the document', { skip }, async () => {
  const html = ref('<p>Hello</p>');
  const count = ref(0);
  const { container, unmount } = mount('<smooth-editor change-delay="100" v-model="html" /><span class="count">{{ count }}</span>', () => ({
    html,
    count,
  }));
  try {
    const el = container.querySelector('smooth-editor');
    type(el, '!');
    const doc = tiptap(el).state.doc;
    count.value++; // vModelText.beforeUpdate sets el.value = '<p>Hello</p>' (the model): an echo, ignored
    await nextTick();
    assert.equal(container.querySelector('.count').textContent, '1');
    assert.equal(el.value, '<p>Hello!</p>');
    assert.equal(tiptap(el).state.doc, doc, 'the content was not replaced (the cursor stays)');
    assert.equal(html.value, '<p>Hello</p>');
    await sleep(150);
    assert.equal(html.value, '<p>Hello!</p>');
  } finally {
    unmount();
  }
});

test('documented limitation: v-model.lazy (and :value + @change) put the old value back on an unrelated re-render', { skip }, async () => {
  // Vue skips the lazy write-back only when document.activeElement is the element itself; in light DOM the focused
  // node is the inner surface. If this test fails, Vue changed: revisit the README's "no .lazy" note.
  const lazy = ref('<p>Lazy</p>');
  const manual = ref('<p>Manual</p>');
  const count = ref(0);
  const { container, unmount } = mount(
    `<smooth-editor change-delay="0" v-model.lazy="lazy" />
     <smooth-editor change-delay="0" :value="manual" @change="manual = $event.detail.html" />
     <span>{{ count }}</span>`,
    () => ({ lazy, manual, count }),
  );
  try {
    const [a, b] = container.querySelectorAll('smooth-editor');
    for (const el of [a, b]) {
      tiptap(el).commands.focus();
      type(el, ' typed');
    }
    await sleep(); // input fires; change waits for blur
    assert.equal(a.value, '<p>Lazy typed</p>');
    assert.equal(lazy.value, '<p>Lazy</p>');
    assert.notEqual(document.activeElement, a);
    count.value++;
    await nextTick();
    assert.equal(a.value, '<p>Lazy</p>', '.lazy: the typing is reverted');
    assert.equal(b.value, '<p>Manual</p>', ':value + @change: the typing is reverted');
  } finally {
    unmount();
  }
});

test('registered before mount: inner native input and composition events never reach v-model', { skip }, async () => {
  const html = ref('<p>a</p>');
  const writes = [];
  watch(html, (v) => writes.push(v), { flush: 'sync' });
  const { container, unmount } = mount('<smooth-editor change-delay="10000" v-model="html" />', () => ({ html }));
  try {
    const el = container.querySelector('smooth-editor');
    const surface = el.querySelector('.ProseMirror');
    type(el, 'b');
    surface.dispatchEvent(new window.CompositionEvent('compositionstart', { bubbles: true }));
    surface.dispatchEvent(new window.CompositionEvent('compositionend', { bubbles: true }));
    surface.dispatchEvent(new window.InputEvent('input', { bubbles: true }));
    surface.dispatchEvent(new window.Event('change', { bubbles: true }));
    await nextTick();
    assert.deepEqual(writes, []);
    assert.equal(el.value, '<p>ab</p>');
  } finally {
    unmount();
  }
});

// --- Other bindings -------------------------------------------------------------------------------------

test('.theme and .uploadImage set properties; :upload-image.prop sets a wrong one; .prop.camel works', { skip }, () => {
  const theme = { accent: '#e11d48' };
  const upload = async () => null;
  const { container, unmount } = mount(
    `<smooth-editor output-mode="inline" .theme="theme" .uploadImage="upload" />
     <smooth-editor :upload-image.prop="upload" />
     <smooth-editor :upload-image.prop.camel="upload" :uploadImage.prop="upload" />`,
    () => ({ theme, upload }),
  );
  try {
    const [a, b, c] = container.querySelectorAll('smooth-editor');
    assert.equal(a.theme, theme);
    assert.equal(a.uploadImage, upload);
    assert.equal(a.getAttribute('theme'), null);
    assert.equal(b.uploadImage, null, 'a .prop key is not camelized');
    assert.equal(b['upload-image'], upload);
    assert.equal(c.uploadImage, upload);
  } finally {
    unmount();
  }
});

test('registered first: :theme, :blocks (array) and :locale without .prop reach the properties', { skip }, async () => {
  const theme = { accent: '#e11d48' };
  const locale = ref('vi');
  const { container, unmount } = mount('<smooth-editor :theme="theme" :blocks="[\'badge\', \'table\']" :locale="locale" />', () => ({
    theme,
    locale,
  }));
  try {
    const el = container.querySelector('smooth-editor');
    assert.equal(el.theme, theme);
    assert.equal(el.blocks, 'badge table');
    const title = () => el.querySelector('[data-se-cmd="bold"]').getAttribute('title');
    const { locales } = await import('@hnanh90/smooth-editor');
    assert.equal(title(), locales.vi.bold);
    locale.value = 'en';
    await nextTick();
    assert.equal(title(), locales.en.bold);
  } finally {
    unmount();
  }
});

test(':readonly and :disabled toggle the editor; min-height is an attribute', { skip }, async () => {
  const ro = ref(true);
  const off = ref(false);
  const { container, unmount } = mount('<smooth-editor min-height="320" :readonly="ro" :disabled="off" />', () => ({ ro, off }));
  try {
    const el = container.querySelector('smooth-editor');
    assert.equal(el.getAttribute('min-height'), '320');
    assert.equal(el.querySelector('.se-editor').style.getPropertyValue('--se-min-height'), '320px');
    assert.ok(el.hasAttribute('readonly'));
    assert.equal(tiptap(el).isEditable, false);
    ro.value = false;
    await nextTick();
    assert.ok(!el.hasAttribute('readonly'));
    assert.equal(tiptap(el).isEditable, true);
    off.value = true;
    await nextTick();
    assert.equal(el.disabled, true);
    assert.ok(el.hasAttribute('disabled'), 'disabled reflects');
    assert.equal(tiptap(el).isEditable, false);
  } finally {
    unmount();
  }
});

// --- SSR and hydration ----------------------------------------------------------------------------------

const SSR_TEMPLATE = '<form><smooth-editor name="body" change-delay="0" v-model="html" .theme="theme" :readonly="ro" locale="vi" /></form>';
const SSR_HTML = '<p>a "b" &amp; <strong>c</strong></p>';

test('SSR: v-model renders the escaped value attribute (the default value); .prop bindings are left out', { skip }, async () => {
  const app = createSSRApp({ template: SSR_TEMPLATE, data: () => ({ html: SSR_HTML, theme: { accent: 'red' }, ro: true }) });
  app.config.compilerOptions.isCustomElement = isCustomElement;
  const html = await renderToString(app);
  assert.match(html, /<smooth-editor [^>]*name="body"/);
  assert.match(html, /<smooth-editor [^>]*\breadonly\b/);
  assert.match(html, /<smooth-editor [^>]*locale="vi"/);
  assert.ok(html.includes('value="&lt;p&gt;a &quot;b&quot; &amp;amp; &lt;strong&gt;c&lt;/strong&gt;&lt;/p&gt;"'), html);
  assert.doesNotMatch(html, /theme/);
});

/** The module code that renders SSR_TEMPLATE, hydrates it with the element defined before or after, and edits. */
const hydrateCode = (late) => `
  const { createSSRApp, nextTick } = await import('vue');
  const { renderToString } = await import('vue/server-renderer');
  const def = { template: ${JSON.stringify(SSR_TEMPLATE)}, data: () => ({ html: ${JSON.stringify(SSR_HTML)}, theme: { accent: '#e11d48' }, ro: false }) };
  const warnings = [];
  const make = () => {
    const app = createSSRApp(def);
    app.config.compilerOptions.isCustomElement = (t) => t === 'smooth-editor';
    app.config.warnHandler = (m) => warnings.push(m);
    return app;
  };
  const container = document.createElement('div');
  container.innerHTML = await renderToString(make());
  document.body.append(container);
  ${late ? '' : "await import('@hnanh90/smooth-editor/element');"}
  const vm = make().mount(container);
  await new Promise((r) => setTimeout(r, 0));
  ${late ? "await import('@hnanh90/smooth-editor/element');" : ''}
  const el = container.querySelector('smooth-editor');
  const { locales } = await import('@hnanh90/smooth-editor');
  const out = {
    value: el.value === vm.html,
    theme: el.theme && el.theme.accent,
    frames: el.querySelectorAll('.se-editor').length,
    vi: el.querySelector('[data-se-cmd="bold"]').getAttribute('title') === locales.vi.bold,
  };
  const ed = el.querySelector('.ProseMirror').editor;
  ed.commands.insertContentAt(ed.state.doc.content.size - 1, 'Z');
  await new Promise((r) => setTimeout(r, 0));
  await nextTick();
  out.model = vm.html;
  out.warnings = warnings;
  console.log(JSON.stringify(out));`;

for (const late of [false, true]) {
  test(`hydration with the element defined ${late ? 'after' : 'before'} mount: one editor, the model, .theme and locale (separate process)`, { skip }, () => {
    const out = child(hydrateCode(late));
    assert.deepEqual(out, {
      value: true,
      theme: '#e11d48',
      frames: 1,
      vi: true,
      model: SSR_HTML.replace('</strong></p>', 'Z</strong></p>'),
      warnings: [],
    });
  });
}

test('registered after mount: :theme becomes an attribute, .prop survives, an inner native input reaches v-model once (separate process)', { skip }, () => {
  const out = child(`
    const { createApp, nextTick } = await import('vue');
    const writes = [];
    const app = createApp({
      template: '<smooth-editor change-delay="10000" v-model="html" :theme="theme" :blocks="blocks" .uploadImage="up" />',
      data: () => ({ html: '<p>a</p>', theme: { accent: 'red' }, blocks: ['badge', 'table'], up: async () => null }),
      watch: { html: { handler: (v) => writes.push(v), flush: 'sync' } },
    });
    app.config.compilerOptions.isCustomElement = (t) => t === 'smooth-editor';
    const container = document.createElement('div');
    document.body.append(container);
    const vm = app.mount(container);
    await import('@hnanh90/smooth-editor/element');
    const el = container.querySelector('smooth-editor');
    const out = {
      themeAttribute: el.getAttribute('theme'),
      theme: el.theme,
      blocks: el.blocks,
      upload: typeof el.uploadImage,
    };
    const ed = el.querySelector('.ProseMirror').editor;
    ed.commands.insertContentAt(ed.state.doc.content.size - 1, 'b');
    el.querySelector('.ProseMirror').dispatchEvent(new window.InputEvent('input', { bubbles: true }));
    await nextTick();
    out.writes = writes;
    app.unmount(); // tears the element down, which clears its 10 s timer
    console.log(JSON.stringify(out));`);
  assert.deepEqual(out, {
    themeAttribute: '[object Object]',
    theme: null,
    blocks: 'badge,table',
    upload: 'function',
    writes: ['<p>ab</p>'],
  });
});

// --- KeepAlive and v-if ---------------------------------------------------------------------------------

test('<KeepAlive> deactivation tears the element down: the pending edit reaches the model; reactivation rebuilds it without undo', { skip }, async () => {
  const show = ref(true);
  const html = ref('<p>a</p>');
  const Child = {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    computed: {
      model: {
        get() {
          return this.modelValue;
        },
        set(v) {
          this.$emit('update:modelValue', v);
        },
      },
    },
    template: '<smooth-editor change-delay="10000" v-model="model" />',
  };
  const { container, unmount } = mount('<KeepAlive><Child v-if="show" v-model="html" /></KeepAlive>', () => ({ show, html }), {
    component: { components: { Child } },
  });
  try {
    const el = container.querySelector('smooth-editor');
    const surface = el.querySelector('.ProseMirror');
    type(el, 'K');
    show.value = false;
    await nextTick();
    await sleep(); // teardown waits a microtask
    assert.equal(el.isConnected, false);
    assert.equal(el.querySelector('.se-editor'), null);
    assert.equal(html.value, '<p>aK</p>', 'the pending edit reached the model');
    show.value = true;
    await nextTick();
    assert.equal(container.querySelector('smooth-editor'), el, 'the same element');
    assert.notEqual(el.querySelector('.ProseMirror'), surface, 'a new editor');
    assert.equal(el.value, '<p>aK</p>');
    assert.equal(tiptap(el).can().undo(), false, 'undo history is lost');
  } finally {
    unmount();
  }
});

test('v-if removal with a pending edit: the model receives it', { skip }, async () => {
  const show = ref(true);
  const html = ref('<p>b</p>');
  const { container, unmount } = mount('<smooth-editor v-if="show" change-delay="10000" v-model="html" />', () => ({ show, html }));
  try {
    type(container.querySelector('smooth-editor'), 'V');
    show.value = false;
    await nextTick();
    await sleep();
    assert.equal(container.querySelector('smooth-editor'), null);
    assert.equal(html.value, '<p>bV</p>');
  } finally {
    unmount();
  }
});

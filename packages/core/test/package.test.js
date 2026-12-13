// Checks the npm build in dist/ (written by `npm run build`; skipped when it is missing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIXTURES } from './fixtures.js';
import { rcl } from './paths.js';

const core = new URL('../', import.meta.url);
const dist = new URL('dist/', core);
const skip = existsSync(fileURLToPath(dist)) ? false : 'dist/ is missing: run `npm run build` first';
const pkg = JSON.parse(readFileSync(new URL('package.json', core), 'utf8'));
const STYLES = ['smooth-editor.css', 'smooth-content.css'];
/** The UI locale codes: one per locales/<code>.json. */
const LOCALES = readdirSync(new URL('locales/', core))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -'.json'.length))
  .sort();
/** What the `*` of each pattern export stands for. */
const WILDCARDS = { './styles/*': STYLES, './locales/*': LOCALES };
const json = (url) => JSON.parse(readFileSync(url, 'utf8'));

/** The files of an exports entry: a string target, or every condition of an object target. */
const targetFiles = (target) => (typeof target === 'string' ? [target] : Object.values(target).flatMap(targetFiles));

/** The JS file of an exports entry: the string target, or the `default` condition. */
const runtimeTarget = (key) => {
  const target = pkg.exports[key];
  return typeof target === 'string' ? target : target.default;
};

/** The module specifiers a built file imports (static and dynamic). */
const importsOf = (code) => [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)].map((m) => m[1]);

test('every exports target exists (patterns expanded over the styles and the locale files)', { skip }, () => {
  for (const [key, target] of Object.entries(pkg.exports)) {
    for (const pattern of targetFiles(target)) {
      assert.equal(pattern.includes('*'), key.includes('*'), `${key}: a pattern maps to a pattern`);
      const files = key.includes('*') ? WILDCARDS[key].map((name) => pattern.replace('*', name)) : [pattern];
      for (const file of files) assert.ok(existsSync(fileURLToPath(new URL(file, core))), `${key} → ${file}`);
    }
  }
  assert.deepEqual(LOCALES, ['en', 'vi']);
  for (const file of ['LICENSE', 'NOTICE', 'THIRD-PARTY-NOTICES.md']) assert.ok(existsSync(fileURLToPath(new URL(file, dist))), file);
});

test('every JS entry has types: a `types` condition first (a .d.ts), then `default`; the stylesheets have none', { skip }, () => {
  assert.equal(pkg.types, './dist/types/index.d.ts');
  assert.ok(existsSync(fileURLToPath(new URL(pkg.types, core))), pkg.types);
  for (const [key, target] of Object.entries(pkg.exports)) {
    if (key === './styles/*') {
      assert.equal(typeof target, 'string', key);
      continue;
    }
    assert.deepEqual(Object.keys(target), ['types', 'default'], key);
    assert.match(target.types, /\.d\.ts$/, key);
    assert.match(target.default, /\.js$/, key);
  }
  assert.equal(pkg.exports['.'].types, pkg.types);
  assert.equal(pkg.exports['./standalone'].types, pkg.types, 'the standalone build has the same API');
});

test('dist/index.js imports the locale modules next to it; the standalone, element and RCL bundles inline them', { skip }, () => {
  const lib = readFileSync(new URL('index.js', dist), 'utf8');
  assert.deepEqual(importsOf(lib).filter((s) => s.startsWith('.')).sort(), LOCALES.map((code) => `./locales/${code}.js`));
  // esbuild writes non-ASCII characters as \uXXXX (upper-case hex).
  const bold = [...json(new URL('locales/vi.json', core)).bold]
    .map((c) => (c.charCodeAt(0) < 0x80 ? c : `\\u${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`))
    .join('');
  assert.ok(!lib.includes(bold), 'dist/index.js has no inlined labels');
  const bundles = {
    standalone: new URL('standalone/smooth-editor.js', dist),
    standaloneElement: new URL('standalone/element.js', dist),
    element: new URL('element.js', dist),
    rcl: new URL('wwwroot/smooth-editor.js', rcl),
  };
  for (const [name, file] of Object.entries(bundles)) {
    assert.ok(!importsOf(readFileSync(file, 'utf8')).some((s) => s.includes('locales/')), `${name}: no locale import`);
  }
  for (const name of ['standalone', 'rcl']) assert.ok(readFileSync(bundles[name], 'utf8').includes(bold), `${name} inlines vi`);
});

test('dist/locales/<code>.js is the frozen locale JSON and imports without a DOM (separate process)', { skip }, () => {
  for (const code of LOCALES) {
    const file = new URL(`locales/${code}.js`, dist);
    assert.deepEqual(importsOf(readFileSync(file, 'utf8')), [], `${code}.js imports nothing`);
    const script = `
      const { default: labels } = await import(${JSON.stringify(file.href)});
      const expected = ${JSON.stringify(json(new URL(`locales/${code}.json`, core)))};
      if (!Object.isFrozen(labels)) process.exit(3);
      if (JSON.stringify(labels) !== JSON.stringify(expected)) process.exit(4);`;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${code}: ${result.stderr}`);
  }
});

test('dist/index.js gives the locale modules as locales', { skip }, async () => {
  const { locales } = await import(new URL('index.js', dist).href);
  assert.deepEqual(Object.keys(locales).sort(), LOCALES);
  for (const code of LOCALES) {
    const { default: labels } = await import(new URL(`locales/${code}.js`, dist).href);
    assert.deepEqual(locales[code], labels, code);
  }
});

test('dist/element.js has every built-in locale at runtime: locale="vi" gives Vietnamese titles (separate process)', { skip }, () => {
  const setup = new URL('test/setup.js', core).href;
  const entry = new URL('element.js', dist).href;
  const { bold: viBold } = json(new URL('locales/vi.json', core));
  const { bold: enBold } = json(new URL('locales/en.json', core));
  const code = `
    await import(${JSON.stringify(entry)});
    const el = document.createElement('smooth-editor');
    el.setAttribute('locale', 'vi');
    document.body.append(el);
    const title = () => el.querySelector('[data-se-cmd="bold"]')?.getAttribute('title');
    if (title() !== ${JSON.stringify(viBold)}) process.exit(3);
    el.locale = 'en';
    if (title() !== ${JSON.stringify(enBold)}) process.exit(4);
    el.remove();`;
  const result = spawnSync(process.execPath, ['--import', setup, '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('dist/index.js keeps Tiptap external; the standalone build bundles it', { skip }, () => {
  const lib = readFileSync(new URL('index.js', dist), 'utf8');
  const standalone = readFileSync(new URL('standalone/smooth-editor.js', dist), 'utf8');
  const bareImport = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](?:@tiptap\/|prosemirror-|linkifyjs)/;
  assert.ok(/from\s*"@tiptap\/core"/.test(lib), 'dist/index.js imports @tiptap/core');
  assert.ok(/from\s*"@tiptap\/starter-kit"/.test(lib), 'dist/index.js imports @tiptap/starter-kit');
  assert.ok(!bareImport.test(standalone), 'the standalone build has no package imports');
});

test('the ./policy export has no Tiptap and works in plain Node (separate process, no DOM)', { skip }, () => {
  assert.equal(runtimeTarget('./policy'), './dist/policy.js');
  const file = new URL('policy.js', dist);
  assert.doesNotMatch(readFileSync(file, 'utf8'), /@tiptap|prosemirror/);
  assert.deepEqual(importsOf(readFileSync(file, 'utf8')), [], 'dist/policy.js imports nothing (no sanitizer either)');
  const code = `
    const policy = await import(${JSON.stringify(file.href)});
    const { contentPolicy, isAllowedClass, safeUrl, safeLinkUrl, toSanitizeHtmlOptions, installDomPurifyHooks } = policy;
    if (contentPolicy.classPrefix !== 'se-' || !contentPolicy.tags.includes('p')) process.exit(3);
    if (!isAllowedClass('se-x') || safeUrl('javascript:x') !== '' || safeLinkUrl('mailto:a@b.example') === '') process.exit(4);
    if (typeof globalThis.document !== 'undefined' || typeof globalThis.window !== 'undefined') process.exit(5);
    const options = toSanitizeHtmlOptions({ outputMode: 'inline' });
    if (!options.allowedTags.includes('p') || !options.allowedStyles || typeof options.transformTags['*'] !== 'function') process.exit(6);
    if (toSanitizeHtmlOptions().allowedAttributes['*'].includes('style')) process.exit(7);
    const calls = [];
    const fake = { setConfig: (c) => calls.push(c), addHook: (e, f) => calls.push(e), removeHook: () => {} };
    if (installDomPurifyHooks(fake) !== fake || calls[0].ALLOWED_TAGS.length === 0 || calls[1] !== 'uponSanitizeAttribute') process.exit(8);
    let threw = false;
    try { installDomPurifyHooks({}); } catch (e) { threw = e instanceof TypeError; }
    if (!threw) process.exit(9);
    if (Object.keys(policy).sort().join() !== 'contentPolicy,installDomPurifyHooks,isAllowedClass,safeLinkUrl,safeUrl,toSanitizeHtmlOptions') process.exit(10);`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('the sanitizer adapters reach only dist/policy.js: not the library, standalone, element or RCL bundles', { skip }, () => {
  // Names and strings that only src/sanitizers.js has (minified bundles keep property names and strings).
  const markers = ['toSanitizeHtmlOptions', 'installDomPurifyHooks', 'uponSanitizeAttribute', 'allowedSchemesAppliedToAttributes', 'ALLOWED_URI_REGEXP'];
  const policy = readFileSync(new URL('policy.js', dist), 'utf8');
  for (const marker of markers) assert.ok(policy.includes(marker), `dist/policy.js has ${marker}`);
  const bundles = {
    'dist/index.js': new URL('index.js', dist),
    'dist/standalone/smooth-editor.js': new URL('standalone/smooth-editor.js', dist),
    'dist/element.js': new URL('element.js', dist),
    'dist/standalone/element.js': new URL('standalone/element.js', dist),
    'dist/content.js': new URL('content.js', dist),
    'wwwroot/smooth-editor.js': new URL('wwwroot/smooth-editor.js', rcl),
    'wwwroot/smooth-content.js': new URL('wwwroot/smooth-content.js', rcl),
  };
  for (const [name, file] of Object.entries(bundles)) {
    const code = readFileSync(file, 'utf8');
    for (const marker of markers) assert.ok(!code.includes(marker), `${name} has no ${marker}`);
  }
});

test('the ./content export has no Tiptap and imports without a DOM (separate process)', { skip }, () => {
  assert.equal(runtimeTarget('./content'), './dist/content.js');
  const file = new URL('content.js', dist);
  assert.doesNotMatch(readFileSync(file, 'utf8'), /@tiptap|prosemirror/);
  const code = `
    const { enhanceSliders, contentLocales } = await import(${JSON.stringify(file.href)});
    if (typeof enhanceSliders !== 'function' || contentLocales.vi.slideNext !== 'Ảnh tiếp theo') process.exit(3);`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('dist/styles are the styles/ sources, byte for byte', { skip }, () => {
  for (const name of STYLES) {
    const copy = readFileSync(new URL(`styles/${name}`, dist));
    const source = readFileSync(new URL(`styles/${name}`, core));
    assert.ok(copy.equals(source), name);
  }
});

test('the wwwroot stylesheets are the banner line plus the styles/ sources', () => {
  for (const name of STYLES) {
    const banner = `/* Built from packages/core/styles/${name} by npm run build. Edit the source, not this copy. */\n`;
    const copy = readFileSync(new URL(`wwwroot/${name}`, rcl));
    const source = readFileSync(new URL(`styles/${name}`, core));
    assert.ok(copy.equals(Buffer.concat([Buffer.from(banner), source])), `${name}: run \`npm run build\``);
  }
});

test('dist/standalone/smooth-content.js is the slider script of the RCL (wwwroot/smooth-content.js), byte for byte', { skip }, () => {
  const copy = readFileSync(new URL('standalone/smooth-content.js', dist));
  assert.ok(copy.equals(readFileSync(new URL('wwwroot/smooth-content.js', rcl))), 'run `npm run build`');
  // A classic script for <script defer>, not an entry: bundlers import ./content and call enhanceSliders().
  assert.deepEqual(importsOf(copy.toString('utf8')), []);
  const targets = Object.values(pkg.exports).flatMap(targetFiles);
  assert.ok(!targets.includes('./dist/standalone/smooth-content.js'), 'no exports entry');
});

test('dist/index.js creates an editor that round-trips a fixture', { skip }, async () => {
  const { createEditor, locales, safeUrl, safeLinkUrl, DEFAULT_THEME, contentPolicy, themeToCssVariables } = await import(
    new URL('index.js', dist).href
  );
  assert.equal(themeToCssVariables({ accent: 'red' }), '--se-accent:red;');
  assert.equal(contentPolicy.classPrefix, 'se-');
  assert.equal(typeof safeUrl, 'function');
  assert.equal(typeof safeLinkUrl, 'function');
  assert.ok(DEFAULT_THEME && locales.en && locales.vi);
  const editor = createEditor(document.createElement('div'), { html: FIXTURES.callout, toolbar: false });
  try {
    assert.equal(editor.getHtml(), FIXTURES.callout);
  } finally {
    editor.destroy();
  }
});

test('dist/index.js exports exactly the public names (the internal HOST_UPLOAD symbol is not one)', { skip }, async () => {
  const lib = await import(new URL('index.js', dist).href);
  assert.deepEqual(Object.keys(lib).sort(), [
    'DEFAULT_THEME', 'contentPolicy', 'createEditor', 'defineSmoothEditor', 'locales', 'safeLinkUrl', 'safeUrl', 'themeToCssVariables',
  ]);
  assert.ok(Object.values(lib).every((v) => typeof v !== 'symbol'));
});

test('the standalone build creates an editor with its toolbar (separate process)', { skip }, () => {
  const setup = new URL('test/setup.js', core).href;
  const standalone = new URL('standalone/smooth-editor.js', dist).href;
  const code = `
    const { createEditor } = await import(${JSON.stringify(standalone)});
    const root = document.createElement('div');
    const editor = createEditor(root, { html: ${JSON.stringify(FIXTURES.steps)} });
    if (editor.getHtml() !== ${JSON.stringify(FIXTURES.steps)}) process.exit(3);
    if (!root.querySelector('.se-editor > .se-toolbar[role=toolbar]')) process.exit(4);
    editor.destroy();`;
  const result = spawnSync(process.execPath, ['--import', setup, '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('the element entries: tiny, no Tiptap, and their only import is the core next to them', { skip }, () => {
  assert.equal(runtimeTarget('./element'), './dist/element.js');
  assert.equal(runtimeTarget('./standalone/element'), './dist/standalone/element.js');
  assert.ok(pkg.sideEffects.includes('./dist/element.js'), 'sideEffects: ./dist/element.js');
  assert.ok(pkg.sideEffects.includes('./dist/standalone/element.js'), 'sideEffects: ./dist/standalone/element.js');
  for (const [file, core] of [['element.js', './index.js'], ['standalone/element.js', './smooth-editor.js']]) {
    const code = readFileSync(new URL(file, dist), 'utf8');
    assert.ok(Buffer.byteLength(code) < 1024, `${file} is under 1 KB`);
    assert.doesNotMatch(code, /@tiptap|prosemirror/, file);
    assert.deepEqual(importsOf(code), [core], file);
  }
});

test('dist/element.js imports without a DOM and registers nothing (separate process)', { skip }, () => {
  const file = new URL('element.js', dist).href;
  const code = `await import(${JSON.stringify(file)}); if (typeof globalThis.customElements !== 'undefined') process.exit(3);`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('dist/standalone/element.js defines <smooth-editor>, which round-trips its value (separate process)', { skip }, () => {
  const setup = new URL('test/setup.js', core).href;
  const entry = new URL('standalone/element.js', dist).href;
  const standalone = new URL('standalone/smooth-editor.js', dist).href;
  const code = `
    await import(${JSON.stringify(entry)});
    const Ctor = customElements.get('smooth-editor');
    if (typeof Ctor !== 'function') process.exit(3);
    const { defineSmoothEditor } = await import(${JSON.stringify(standalone)});
    if (defineSmoothEditor() !== Ctor) process.exit(4); // one core copy: the entry used the standalone build
    const el = document.createElement('smooth-editor');
    el.setAttribute('value', ${JSON.stringify(FIXTURES.steps)});
    document.body.append(el);
    if (el.value !== ${JSON.stringify(FIXTURES.steps)}) process.exit(5);
    if (!el.querySelector(':scope > .se-editor > .se-toolbar[role=toolbar]')) process.exit(6);
    el.remove();`;
  const result = spawnSync(process.execPath, ['--import', setup, '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('the ./vue entry has types only: dist/vue.js exports and imports nothing; vue is an optional peer', { skip }, async () => {
  assert.deepEqual(pkg.exports['./vue'], { types: './dist/types/vue.d.ts', default: './dist/vue.js' });
  const code = readFileSync(new URL('vue.js', dist), 'utf8');
  assert.equal(code.replace(/^\/\/.*\n/gm, ''), 'export {};\n');
  assert.deepEqual(Object.keys(await import(new URL('vue.js', dist).href)), []);
  const types = readFileSync(new URL('types/vue.d.ts', dist), 'utf8');
  assert.match(types, /declare module 'vue'/);
  assert.match(types, /interface GlobalComponents/);
  // The main declarations never mention Vue: apps without Vue must type-check.
  for (const name of ['index.d.ts', 'element.d.ts', 'element-entry.d.ts', 'policy.d.ts', 'content.d.ts']) {
    assert.doesNotMatch(readFileSync(new URL(`types/${name}`, dist), 'utf8'), /from 'vue'|declare module 'vue'/, name);
  }
  // Any version: an optional peer that a Vue 2 or 3.0–3.4 app does not satisfy would fail its install (ERESOLVE),
  // although only the ./vue types need Vue 3.5.
  assert.deepEqual(pkg.peerDependencies, { vue: '*' });
  assert.deepEqual(pkg.peerDependenciesMeta, { vue: { optional: true } });
  assert.ok(!pkg.dependencies.vue && !pkg.devDependencies.vue, 'vue is not a dependency of the core');
});

test('the Blazor bundle (wwwroot/smooth-editor.js) does not contain the custom element', () => {
  const bundle = readFileSync(new URL('wwwroot/smooth-editor.js', rcl), 'utf8');
  assert.doesNotMatch(bundle, /customElements|attachInternals/);
});

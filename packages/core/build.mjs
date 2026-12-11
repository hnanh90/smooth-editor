// Builds the editor core. Every path comes from this file's location, so it runs from any working directory.
//   npm run build   → src/SmoothEditor/wwwroot/smooth-editor.js (Blazor adapter) + smooth-content.js (committed)
//                     dist/index.js (library build, Tiptap external), dist/policy.js (allow-list, no Tiptap),
//                     dist/content.js (enhanceSliders for public pages),
//                     dist/standalone/smooth-editor.js (everything bundled), dist/standalone/smooth-content.js (the
//                     same slider script as wwwroot/smooth-content.js, for plain HTML and CDN pages), dist/element.js and
//                     dist/standalone/element.js (register <smooth-editor> and import the core next to them),
//                     dist/locales/<code>.js + .d.ts (one module per locales/<code>.json; dist/index.js imports them),
//                     dist/types/ (types/*.d.ts copied, labels/enums .d.ts generated from the JSON), dist/vue.js (empty:
//                     ./vue has types only),
//                     dist/styles/*.css and the license files (dist/ is not committed).
//                     The stylesheets in styles/ are copied to wwwroot (with a banner line, committed) and dist/styles.
//                     The standalone, element and RCL bundles keep the locales inlined.
//   npm run watch   → rebuild on change (the CSS, locale modules and types are written once at start; run
//                     `npm run build` after editing them)
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENUM_TYPES, labelsInterface, union } from './types-gen.mjs';

const pkg = path.dirname(fileURLToPath(import.meta.url)); // packages/core
const repo = path.resolve(pkg, '../..');
const out = path.join(repo, 'src/SmoothEditor/wwwroot');
const dist = path.join(pkg, 'dist');
const watch = process.argv.includes('--watch');

/** The element entries import the core they sit next to (`to`), so a page has one copy of it. */
const coreExternal = (to) => ({
  name: 'core-external',
  setup(b) {
    b.onResolve({ filter: /^\.\/index\.js$/ }, () => ({ path: to, external: true }));
  },
});

/** dist/index.js imports the generated locale modules, so a page that also imports ./locales/<code> has one copy. */
const localesExternal = {
  name: 'locales-external',
  setup(b) {
    b.onResolve({ filter: /^\.\.\/locales\/([a-z]{2,3}(?:-[a-z0-9]+)*)\.json$/i }, (args) => ({
      path: `./locales/${path.basename(args.path, '.json')}.js`,
      external: true,
    }));
  },
};

/** The slider script for public pages (an IIFE): one config, written to wwwroot and to dist/standalone. */
const contentScript = (outfile) => ({
  entryPoints: ['src/content-auto.js'],
  outfile,
  format: 'iife',
  bundle: true,
  minify: !watch,
  target: ['es2020'],
});

const configs = [
  {
    entryPoints: ['src/blazor-adapter.js'],
    outfile: path.join(out, 'smooth-editor.js'),
    format: 'esm',
    bundle: true,
    minify: !watch,
    sourcemap: watch ? 'inline' : false,
    target: ['es2020'],
    legalComments: 'eof',
  },
  contentScript(path.join(out, 'smooth-content.js')),
  contentScript(path.join(dist, 'standalone/smooth-content.js')),
  {
    entryPoints: ['src/index.js'],
    outfile: path.join(dist, 'index.js'),
    format: 'esm',
    bundle: true,
    packages: 'external',
    minify: false,
    target: ['es2020'],
    plugins: [localesExternal],
  },
  {
    entryPoints: ['src/content.js'],
    outfile: path.join(dist, 'content.js'),
    format: 'esm',
    bundle: true,
    packages: 'external',
    minify: false,
    target: ['es2020'],
  },
  {
    entryPoints: ['src/policy.js'],
    outfile: path.join(dist, 'policy.js'),
    format: 'esm',
    bundle: true,
    packages: 'external',
    minify: false,
    target: ['es2020'],
  },
  {
    entryPoints: ['src/index.js'],
    outfile: path.join(dist, 'standalone/smooth-editor.js'),
    format: 'esm',
    bundle: true,
    minify: !watch,
    sourcemap: watch ? 'inline' : false,
    target: ['es2020'],
    legalComments: 'eof',
  },
  {
    entryPoints: ['src/element-auto.js'],
    outfile: path.join(dist, 'element.js'),
    format: 'esm',
    bundle: true,
    minify: false,
    target: ['es2020'],
    plugins: [coreExternal('./index.js')],
  },
  {
    entryPoints: ['src/element-auto.js'],
    outfile: path.join(dist, 'standalone/element.js'),
    format: 'esm',
    bundle: true,
    minify: !watch,
    target: ['es2020'],
    plugins: [coreExternal('./smooth-editor.js')],
  },
].map((c) => ({ ...c, absWorkingDir: pkg }));

const STYLES = ['smooth-editor.css', 'smooth-content.css'];

/** The first line of each stylesheet copy in wwwroot: says where the source is. */
const cssBanner = (name) =>
  `/* Built from packages/core/styles/${name} by npm run build. Edit the source, not this copy. */\n`;

/**
 * Copies the stylesheets from styles/ into dist/styles (byte for byte) and into wwwroot (with the banner),
 * and the license files into dist/.
 */
function copyAssets() {
  fs.mkdirSync(path.join(dist, 'styles'), { recursive: true });
  for (const name of STYLES) {
    const source = fs.readFileSync(path.join(pkg, 'styles', name));
    fs.writeFileSync(path.join(dist, 'styles', name), source);
    fs.writeFileSync(path.join(out, name), Buffer.concat([Buffer.from(cssBanner(name)), source]));
  }
  for (const name of ['LICENSE', 'NOTICE', 'THIRD-PARTY-NOTICES.md']) fs.copyFileSync(path.join(repo, name), path.join(dist, name));
}

/** The locale codes of a folder: one per <code>.json. */
const localeCodes = (dir) =>
  fs
    .readdirSync(path.join(pkg, dir))
    .filter((f) => f.endsWith('.json'))
    .map((f) => path.basename(f, '.json'))
    .sort();

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(pkg, file), 'utf8'));

/**
 * dist/locales/<code>.js: the labels of locales/<code>.json as a frozen default export (the ./locales/* entries),
 * with its .d.ts.
 */
function writeLocales() {
  fs.mkdirSync(path.join(dist, 'locales'), { recursive: true });
  for (const code of localeCodes('locales')) {
    const labels = readJson(`locales/${code}.json`);
    const banner = `// Generated from locales/${code}.json by npm run build.\n`;
    const js = `${banner}export default Object.freeze(${JSON.stringify(labels, null, 2)});\n`;
    const dts =
      `${banner}import type { SmoothEditorLabels } from '../types/labels.js';\n\n` +
      `declare const labels: Readonly<SmoothEditorLabels>;\nexport default labels;\n`;
    fs.writeFileSync(path.join(dist, 'locales', `${code}.js`), js);
    fs.writeFileSync(path.join(dist, 'locales', `${code}.d.ts`), dts);
  }
}

/**
 * dist/types/: the hand-written declarations of types/, plus labels.d.ts, content-labels.d.ts and enums.d.ts
 * generated from locales/, locales/content/ and spec/enums.json (so they never drift from the JSON).
 */
function writeTypes() {
  const types = path.join(dist, 'types');
  fs.mkdirSync(types, { recursive: true });
  for (const name of fs.readdirSync(path.join(pkg, 'types'))) {
    if (name.endsWith('.d.ts')) fs.copyFileSync(path.join(pkg, 'types', name), path.join(types, name));
  }

  const labels =
    `// Generated from locales/*.json by npm run build.\n\n` +
    labelsInterface('SmoothEditorLabels', 'The UI texts of the editor (the keys of locales/en.json).', readJson('locales/en.json')) +
    `\n/** The built-in locales. */\nexport type LocaleCode = ${union(localeCodes('locales'))};\n`;
  fs.writeFileSync(path.join(types, 'labels.d.ts'), labels);

  const content =
    `// Generated from locales/content/*.json by npm run build.\n\n` +
    labelsInterface('ContentLabels', 'The texts of the slider script (the keys of locales/content/en.json).', readJson('locales/content/en.json')) +
    `\n/** The built-in locales of the slider script. */\nexport type ContentLocaleCode = ${union(localeCodes('locales/content'))};\n`;
  fs.writeFileSync(path.join(types, 'content-labels.d.ts'), content);

  const enums = readJson('spec/enums.json');
  const lines = [];
  for (const [key, value] of Object.entries(enums)) {
    if (key === '$comment') continue;
    const name = ENUM_TYPES[key];
    if (!name) throw new Error(`build.mjs: spec/enums.json "${key}" has no type name in ENUM_TYPES (types-gen.mjs).`);
    const values = Array.isArray(value) ? value : Object.entries(value).filter(([k]) => k !== '$comment').map(([, v]) => v);
    lines.push(`/** spec/enums.json "${key}". */\nexport type ${name} = ${union(values)};\n`);
  }
  fs.writeFileSync(path.join(types, 'enums.d.ts'), `// Generated from spec/enums.json by npm run build.\n\n${lines.join('\n')}`);

  // ./vue is a types-only entry (types/vue.d.ts); its JS file is empty, so a runtime import does not break a bundler.
  fs.writeFileSync(path.join(dist, 'vue.js'), '// @hnanh90/smooth-editor/vue has types only (dist/types/vue.d.ts).\nexport {};\n');
}

if (watch) {
  copyAssets();
  writeLocales();
  writeTypes();
  for (const c of configs) await (await esbuild.context(c)).watch();
  console.log('Watching…');
} else {
  fs.rmSync(dist, { recursive: true, force: true });
  for (const c of configs) await esbuild.build(c);
  copyAssets();
  writeLocales();
  writeTypes();
  const rel = (p) => path.relative(repo, p).split(path.sep).join('/');
  console.log('Built to', rel(out), 'and', rel(dist));
}

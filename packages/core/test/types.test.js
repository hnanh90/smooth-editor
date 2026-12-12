// Checks the public declarations (types/*.d.ts, copied to dist/types by `npm run build`, plus the generated label,
// enum and locale declarations) against the runtime: tsc compiles test/types/*.ts (positive and @ts-expect-error
// cases), and the TypeScript compiler API compares the declared exports, element members, dialog types, commands,
// option keys, labels, enums and theme keys with the built modules and the sources. Skipped without dist/ or
// typescript.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENUM_TYPES, labelsInterface } from '../types-gen.mjs';
import { BUILTIN_DIALOGS } from '../src/ui/dialogs/index.js';
import { COMMANDS } from '../src/commands.js';

const core = new URL('../', import.meta.url);
const dist = new URL('dist/', core);
const require = createRequire(import.meta.url);
const path = (rel, base = core) => fileURLToPath(new URL(rel, base));
const json = (rel) => JSON.parse(readFileSync(new URL(rel, core), 'utf8'));
const sorted = (list) => [...list].map(String).sort();

let ts = null;
try {
  ts = require('typescript');
} catch {
  // not installed: skipped below
}
const skip = !existsSync(path('types/index.d.ts', dist))
  ? 'dist/types is missing: run `npm run build` first'
  : !ts
    ? 'typescript is not installed'
    : false;

/** Public entry → [declaration file, built module], as in the exports map. */
const ENTRIES = {
  '.': ['types/index.d.ts', 'index.js'],
  './standalone': ['types/index.d.ts', 'standalone/smooth-editor.js'],
  './policy': ['types/policy.d.ts', 'policy.js'],
  './content': ['types/content.d.ts', 'content.js'],
  './locales/en': ['locales/en.d.ts', 'locales/en.js'],
  './locales/vi': ['locales/vi.d.ts', 'locales/vi.js'],
};

/** One program over every declaration file, built on first use. */
let cached = null;
function program() {
  if (cached) return cached;
  const files = [...new Set(Object.values(ENTRIES).map(([d]) => path(d, dist)))];
  files.push(path('types/element.d.ts', dist), path('types/element-entry.d.ts', dist));
  const prog = ts.createProgram(files, {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.dom.d.ts', 'lib.es2022.d.ts'],
    types: [],
  });
  cached = { prog, checker: prog.getTypeChecker() };
  return cached;
}

/** The export symbols of a declaration file in dist/. */
function exportsOf(rel) {
  const { prog, checker } = program();
  const source = prog.getSourceFile(path(rel, dist));
  assert.ok(source, rel);
  return checker.getExportsOfModule(checker.getSymbolAtLocation(source));
}

/** An exported symbol of a declaration file, by name. */
function exported(rel, name) {
  const symbol = exportsOf(rel).find((s) => s.name === name);
  assert.ok(symbol, `${rel} exports ${name}`);
  const { checker } = program();
  return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

/** The names declared directly on an interface (not inherited); construct signatures left out. */
const membersOf = (symbol) => [...symbol.members.keys()].map((k) => ts.unescapeLeadingUnderscores(k)).filter((k) => k !== '__new');

/** The literal values of a union type alias (string or number literals). */
function literalsOf(symbol) {
  const type = program().checker.getDeclaredTypeOfSymbol(symbol);
  return (type.isUnion() ? type.types : [type]).map((t) => {
    assert.ok(t.isLiteral(), `${symbol.name}: only literals`);
    return t.value;
  });
}

test('the type tests compile with tsc (strict; positive and @ts-expect-error cases)', { skip }, () => {
  const tsc = require.resolve('typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', path('test/types/tsconfig.json'), '--pretty', 'false'], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

test('./policy type-checks without the DOM lib (test/types/server: lib es2022, no @types)', { skip }, () => {
  const tsc = require.resolve('typescript/bin/tsc');
  const config = path('test/types/server/tsconfig.json');
  assert.deepEqual(JSON.parse(readFileSync(config, 'utf8')).compilerOptions.lib, ['es2022']);
  const result = spawnSync(process.execPath, [tsc, '-p', config, '--pretty', 'false'], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  // policy.d.ts stands alone: no import, no reference, no DOM type.
  const declaration = readFileSync(path('types/policy.d.ts', dist), 'utf8');
  assert.doesNotMatch(declaration, /^\s*import\b|\/\/\/\s*<reference|\b(?:Element|Node|Document|Window|HTML\w*Element)\b/m);
});

test('every entry declares exactly the value exports of its built module', { skip }, async () => {
  const { checker } = program();
  for (const [entry, [declaration, module]] of Object.entries(ENTRIES)) {
    const declared = exportsOf(declaration).filter((s) => {
      const target = s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
      return (target.flags & ts.SymbolFlags.Value) !== 0;
    });
    const runtime = Object.keys(await import(new URL(module, dist).href));
    assert.deepEqual(sorted(declared.map((s) => s.name)), sorted(runtime), entry);
  }
  // The element entries only register the element.
  assert.deepEqual(exportsOf('types/element-entry.d.ts'), []);
  for (const file of ['element.js', 'standalone/element.js']) {
    assert.doesNotMatch(readFileSync(new URL(file, dist), 'utf8'), /\bexport\b/, file);
  }
});

test('SmoothEditorElement declares exactly the members of the element class (lifecycle callbacks aside)', { skip }, async () => {
  const { defineSmoothEditor } = await import(new URL('index.js', dist).href);
  const Ctor = defineSmoothEditor();
  assert.equal(typeof Ctor, 'function');
  const runtime = Object.getOwnPropertyNames(Ctor.prototype).filter((n) => n !== 'constructor' && !n.endsWith('Callback'));
  // addEventListener/removeEventListener are declared only to type the events; HTMLElement has them.
  const declared = membersOf(exported('types/element.d.ts', 'SmoothEditorElement')).filter(
    (n) => n !== 'addEventListener' && n !== 'removeEventListener',
  );
  assert.deepEqual(sorted(declared), sorted(runtime));
  // Static members: formAssociated and observedAttributes (and prototype).
  const statics = Object.getOwnPropertyNames(Ctor).filter((n) => n !== 'length' && n !== 'name');
  assert.deepEqual(sorted(membersOf(exported('types/element.d.ts', 'SmoothEditorElementConstructor'))), sorted(statics));
});

test('the dialog types are the built-in dialogs; CommandName is the command list', { skip }, () => {
  const builtin = Object.keys(BUILTIN_DIALOGS);
  assert.deepEqual(sorted(membersOf(exported('types/index.d.ts', 'DialogAttrsMap'))), sorted(builtin));
  assert.deepEqual(sorted(literalsOf(exported('types/index.d.ts', 'DialogType'))), sorted(builtin));
  assert.deepEqual(sorted(literalsOf(exported('types/index.d.ts', 'CommandName'))), sorted(Object.keys(COMMANDS)));
});

test('SmoothTheme declares the keys of DEFAULT_THEME', { skip }, async () => {
  const { DEFAULT_THEME } = await import(new URL('index.js', dist).href);
  assert.deepEqual(sorted(membersOf(exported('types/index.d.ts', 'SmoothTheme'))), sorted(Object.keys(DEFAULT_THEME)));
});

test('the generated label types are the locale files; the enum types are spec/enums.json', { skip }, () => {
  const codes = (dir) => readdirSync(new URL(dir, core)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  assert.deepEqual(membersOf(exported('types/labels.d.ts', 'SmoothEditorLabels')), Object.keys(json('locales/en.json')));
  assert.deepEqual(sorted(literalsOf(exported('types/labels.d.ts', 'LocaleCode'))), sorted(codes('locales/')));
  assert.deepEqual(membersOf(exported('types/content-labels.d.ts', 'ContentLabels')), Object.keys(json('locales/content/en.json')));
  assert.deepEqual(sorted(literalsOf(exported('types/content-labels.d.ts', 'ContentLocaleCode'))), sorted(codes('locales/content/')));
  // Every list of spec/enums.json has a type (ENUM_TYPES names it), and the type has the list's values.
  const spec = json('spec/enums.json');
  const keys = Object.keys(spec).filter((k) => k !== '$comment');
  assert.deepEqual(sorted(Object.keys(ENUM_TYPES)), sorted(keys), 'ENUM_TYPES names every list');
  const declared = exportsOf('types/enums.d.ts').map((s) => s.name);
  assert.deepEqual(sorted(declared), sorted(Object.values(ENUM_TYPES)));
  for (const key of keys) {
    const list = spec[key];
    const values = Array.isArray(list) ? list : Object.entries(list).filter(([k]) => k !== '$comment').map(([, v]) => v);
    assert.deepEqual(sorted(literalsOf(exported('types/enums.d.ts', ENUM_TYPES[key]))), sorted(values), key);
  }
});

/**
 * The option keys src/editor.js reads, found with the TypeScript parser: in createEditor, `opts.<key>` (and
 * `has(opts, '<key>')`); in its setOptions, `partial.<key>` and `has(partial, '<key>')`.
 */
function optionKeysRead() {
  const file = path('src/editor.js');
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const fn = (parent, name) => {
    let found = null;
    const visit = (node) => {
      if (!found && ts.isFunctionDeclaration(node) && node.name?.text === name) found = node;
      else if (!found) ts.forEachChild(node, visit);
    };
    ts.forEachChild(parent, visit);
    assert.ok(found, `src/editor.js has function ${name}`);
    return found;
  };
  const keysOf = (node, object) => {
    const keys = new Set();
    const visit = (n) => {
      if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === object) keys.add(n.name.text);
      if (ts.isElementAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === object && ts.isStringLiteral(n.argumentExpression)) {
        keys.add(n.argumentExpression.text);
      }
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'has') {
        const [target, key] = n.arguments;
        if (target && ts.isIdentifier(target) && target.text === object && key && ts.isStringLiteral(key)) keys.add(key.text);
      }
      ts.forEachChild(n, visit);
    };
    visit(node);
    return [...keys];
  };
  const create = fn(source, 'createEditor');
  return { create: keysOf(create, 'opts'), set: keysOf(fn(create, 'setOptions'), 'partial') };
}

test('CreateEditorOptions and EditorSetOptions declare exactly the option keys createEditor and setOptions read', { skip }, () => {
  const { checker } = program();
  const { create, set } = optionKeysRead();
  assert.ok(create.length > 10 && set.length > 10, 'the parser found the options');
  assert.deepEqual(sorted(membersOf(exported('types/index.d.ts', 'CreateEditorOptions'))), sorted(create));
  const setType = checker.getDeclaredTypeOfSymbol(exported('types/index.d.ts', 'EditorSetOptions'));
  assert.deepEqual(sorted(setType.getProperties().map((p) => p.name)), sorted(set));
});

test('generated label declarations survive comment-closing and odd label texts (made-up labels)', { skip: ts ? false : 'typescript is not installed' }, () => {
  const labels = {
    close: 'Close */ now',
    nested: 'a /* b */ c',
    star: 'ends with *',
    slash: '/ starts with a slash',
    lines: 'two\nlines\t*/',
    quote: 'say "hi" \ back',
    'data-key': 'a key that is not an identifier',
  };
  const text = labelsInterface('FakeLabels', 'Doc with */ inside', labels);
  for (const line of text.split('\n').filter((l) => l.includes('/**'))) {
    assert.equal(line.indexOf('*/'), line.length - 2, `the comment closes only at the end: ${line}`);
  }
  const dir = mkdtempSync(join(tmpdir(), 'se-types-'));
  try {
    const file = join(dir, 'fake-labels.d.ts');
    writeFileSync(file, text);
    const prog = ts.createProgram([file], { strict: true, noEmit: true, types: [], lib: ['lib.es2022.d.ts'] });
    const diagnostics = ts.getPreEmitDiagnostics(prog).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    assert.deepEqual(diagnostics, [], text);
    const checker = prog.getTypeChecker();
    const source = prog.getSourceFile(file);
    const symbol = checker.getExportsOfModule(checker.getSymbolAtLocation(source)).find((s) => s.name === 'FakeLabels');
    assert.ok(symbol, 'FakeLabels is exported');
    assert.deepEqual(membersOf(symbol), Object.keys(labels));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

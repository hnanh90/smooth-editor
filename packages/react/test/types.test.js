// Checks index.d.ts against index.js: tsc compiles test/types/*.tsx and *.ts (positive and @ts-expect-error cases, and
// the props-parity check against the core's options), and the TypeScript compiler API compares the live props, the
// props the component reads and the ref handle with the declarations. Skipped until the core is built (its
// declarations live in packages/core/dist).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { act, createElement as h, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const pkg = new URL('../', import.meta.url);
const path = (rel, base = pkg) => fileURLToPath(new URL(rel, base));
const coreTypes = new URL('../../core/dist/types/', import.meta.url);
const skip = existsSync(path('index.d.ts', coreTypes)) ? false : 'packages/core/dist is missing: run `npm run build` first';
const sorted = (list) => [...new Set(list)].sort();

test('the type tests compile with tsc (strict; positive and @ts-expect-error cases, props parity)', { skip }, () => {
  const tsc = require.resolve('typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', path('test/types/tsconfig.json'), '--pretty', 'false'], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

/** The declared properties (inherited ones included) of an interface exported by a declaration file. */
function declaredProps(file, name) {
  const prog = ts.createProgram([file], {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.dom.d.ts', 'lib.es2022.d.ts'],
    types: [],
  });
  const checker = prog.getTypeChecker();
  const symbol = checker.getExportsOfModule(checker.getSymbolAtLocation(prog.getSourceFile(file))).find((s) => s.name === name);
  assert.ok(symbol, `${file} exports ${name}`);
  const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  return checker.getDeclaredTypeOfSymbol(target).getProperties().map((p) => p.name);
}

/**
 * What index.js reads, found with the TypeScript parser: the LIVE list, and every prop name it uses (`props.<name>`,
 * `props[key]` over LIVE, `const { … } = props`, `latest.current.<name>`).
 */
function runtimeProps() {
  const file = path('index.js');
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  let live = null;
  const read = new Set();
  const isLatestCurrent = (n) =>
    ts.isPropertyAccessExpression(n) && n.name.text === 'current' && ts.isIdentifier(n.expression) && n.expression.text === 'latest';
  const visit = (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === 'LIVE') {
      const list = n.initializer.arguments?.[0] ?? n.initializer;
      assert.ok(ts.isArrayLiteralExpression(list), 'LIVE is an array literal');
      live = list.elements.map((e) => e.text);
    }
    if (ts.isPropertyAccessExpression(n) && ((ts.isIdentifier(n.expression) && n.expression.text === 'props') || isLatestCurrent(n.expression))) {
      read.add(n.name.text);
    }
    if (ts.isElementAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'props') {
      assert.ok(ts.isIdentifier(n.argumentExpression) && n.argumentExpression.text === 'key', 'props[key] iterates LIVE');
      read.add('[LIVE]');
    }
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer && ts.isIdentifier(n.initializer) && n.initializer.text === 'props') {
      for (const el of n.name.elements) read.add((el.propertyName ?? el.name).text);
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  assert.ok(live, 'index.js declares LIVE');
  assert.ok(read.has('[LIVE]'), 'index.js reads the LIVE props');
  read.delete('[LIVE]');
  return { live, read: [...read, ...live] };
}

test('LIVE is EditorSetOptions; index.js reads exactly the props SmoothEditorProps declares', { skip }, () => {
  const { live, read } = runtimeProps();
  assert.deepEqual(sorted(live), sorted(declaredProps(path('index.d.ts', coreTypes), 'EditorSetOptions')));
  assert.equal(live.length, new Set(live).size, 'no duplicates');
  assert.deepEqual(sorted(read), sorted(declaredProps(path('index.d.ts'), 'SmoothEditorProps')));
});

test('SmoothEditorHandle declares exactly the methods of the ref handle', { skip }, async () => {
  const { SmoothEditor } = await import('@hnanh90/smooth-editor-react');
  const ref = createRef();
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(h(SmoothEditor, { ref })));
  const runtime = Object.keys(ref.current);
  await act(async () => root.unmount());
  assert.deepEqual(sorted(declaredProps(path('index.d.ts'), 'SmoothEditorHandle')), sorted(runtime));
});

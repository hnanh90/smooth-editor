// scripts/package-files.mjs (the prepack/postpack of packages/react), run on a temporary copy of the repository
// layout, never on the repository itself: it copies and removes LICENSE and NOTICE only in a folder directly under
// packages/, and leaves the root's own files alone however the root is reached.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';

const FILES = ['LICENSE', 'NOTICE'];

/** A scratch repository: scripts/package-files.mjs, the root licence files, a root and a package package.json. */
function layout(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'se-package-files-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'scripts'));
  copyFileSync(fileURLToPath(new URL('scripts/package-files.mjs', repo)), path.join(root, 'scripts/package-files.mjs'));
  for (const name of FILES) writeFileSync(path.join(root, name), `${name} of the root\n`);
  writeFileSync(path.join(root, 'package.json'), '{}\n');
  const pkg = path.join(root, 'packages', 'react');
  mkdirSync(pkg, { recursive: true });
  writeFileSync(path.join(pkg, 'package.json'), '{}\n');
  const run = (cwd, action) =>
    spawnSync(process.execPath, [path.join(root, 'scripts/package-files.mjs'), action], { cwd, encoding: 'utf8' });
  const rootFilesIntact = () => {
    for (const name of FILES) assert.equal(readFileSync(path.join(root, name), 'utf8'), `${name} of the root\n`, name);
  };
  return { root, pkg, run, rootFilesIntact };
}

/** The same path with the drive letter's case flipped (Windows), or null. */
const flipDrive = (p) => (/^[a-z]:/i.test(p) ? (p[0] === p[0].toUpperCase() ? p[0].toLowerCase() : p[0].toUpperCase()) + p.slice(1) : null);

test('copy puts LICENSE and NOTICE into the package folder; clean removes them', (t) => {
  const { pkg, run, rootFilesIntact } = layout(t);
  assert.equal(run(pkg, 'copy').status, 0);
  for (const name of FILES) assert.equal(readFileSync(path.join(pkg, name), 'utf8'), `${name} of the root\n`, name);
  const clean = run(pkg, 'clean');
  assert.equal(clean.status, 0, clean.stderr);
  for (const name of FILES) assert.ok(!existsSync(path.join(pkg, name)), name);
  assert.equal(run(pkg, 'clean').status, 0, 'clean without copies is a no-op');
  rootFilesIntact();
});

test('clean and copy refuse the repository root, however it is reached', (t) => {
  const { root, run, rootFilesIntact } = layout(t);
  const roots = [root];
  const flipped = flipDrive(root);
  if (flipped) roots.push(flipped);
  const link = path.join(path.dirname(root), `${path.basename(root)}-link`);
  try {
    symlinkSync(root, link, 'junction');
    t.after(() => rmSync(link, { force: true, recursive: false }));
    roots.push(link);
  } catch {
    // no junction or symlink here: the other spellings still run
  }
  for (const cwd of roots) {
    for (const action of ['clean', 'copy']) {
      const result = run(cwd, action);
      assert.equal(result.status, 1, `${action} in ${cwd}`);
      assert.match(result.stderr, /package-files: run it in a package folder/);
      rootFilesIntact();
    }
  }
});

test('clean refuses folders that are not directly under packages/, and a usage error does nothing', (t) => {
  const { root, pkg, run, rootFilesIntact } = layout(t);
  const nested = path.join(pkg, 'sub');
  mkdirSync(nested);
  writeFileSync(path.join(nested, 'package.json'), '{}\n');
  assert.equal(run(nested, 'copy').status, 1, 'a nested folder');
  assert.equal(run(path.join(root, 'packages'), 'copy').status, 1, 'packages/ itself');
  assert.equal(run(pkg, 'wipe').status, 1, 'an unknown action');
  for (const name of FILES) assert.ok(!existsSync(path.join(pkg, name)) && !existsSync(path.join(nested, name)), name);
  rootFilesIntact();
});

test('clean leaves a LICENSE or NOTICE that is not the root\'s copy, and fails', (t) => {
  const { pkg, run, rootFilesIntact } = layout(t);
  assert.equal(run(pkg, 'copy').status, 0);
  writeFileSync(path.join(pkg, 'NOTICE'), 'a different notice\n');
  const result = run(pkg, 'clean');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /differs/);
  assert.ok(!existsSync(path.join(pkg, 'LICENSE')), 'the equal copy is removed');
  assert.equal(readFileSync(path.join(pkg, 'NOTICE'), 'utf8'), 'a different notice\n');
  rootFilesIntact();
});

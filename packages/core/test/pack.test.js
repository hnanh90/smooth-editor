// Checks what `npm pack` puts into the two npm packages (a dry run at the repository root, as the release packs them):
// the core ships dist/ (the licence files included), its README.md and its package.json; the React wrapper ships
// index.js, index.d.ts, its README.md, its package.json, and the repository's LICENSE and NOTICE, which its prepack
// script copies in and its postpack script removes again. Skipped without dist/ (`npm run build`). The expected file lists are
// expectedPackFiles() of scripts/lib/release.mjs, the same ones the release workflow checks the packed tarballs
// against.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';
import { expectedPackFiles } from '../../../scripts/lib/release.mjs';

const core = new URL('packages/core/', repo);
const react = new URL('packages/react/', repo);
const dist = new URL('dist/', core);
const skip = existsSync(fileURLToPath(dist)) ? false : 'dist/ is missing: run `npm run build` first';
const pkgOf = (dir) => JSON.parse(readFileSync(new URL('package.json', dir), 'utf8'));

/**
 * Runs `npm pack --dry-run --json` for both packages at the repository root and returns one result per package.
 * Under `npm test` it runs the same npm CLI (npm_execpath); the options of the outer command (workspaces,
 * --ignore-scripts, …) are not passed on.
 */
function packDryRun() {
  const args = ['pack', '--dry-run', '--json', '-w', 'packages/core', '-w', 'packages/react'];
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^npm_config_(?:workspaces?|include_workspace_root|if_present|ignore_scripts|dry_run|json|pack_destination)$/i.test(key),
    ),
  );
  const cli = process.env.npm_execpath;
  const options = { cwd: fileURLToPath(repo), env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 };
  const result = cli && /\.c?js$/.test(cli)
    ? spawnSync(process.execPath, [cli, ...args], options)
    : spawnSync('npm', args, { ...options, shell: process.platform === 'win32' });
  assert.equal(result.status, 0, result.stderr);
  // Some npm versions print lifecycle script output on stdout before the JSON.
  const start = result.stdout.search(/^[[{]/m);
  assert.ok(start >= 0, result.stdout);
  const parsed = JSON.parse(result.stdout.slice(start));
  // npm 12 keys the results by package name; earlier versions give an array.
  return Array.isArray(parsed) ? parsed : Object.values(parsed);
}

test('npm pack: the core ships dist/, README.md and package.json; the React wrapper its files plus README.md, LICENSE and NOTICE', { skip }, () => {
  const results = packDryRun();
  const byName = Object.fromEntries(results.map((r) => [r.name, r]));
  const corePkg = pkgOf(core);
  const reactPkg = pkgOf(react);
  assert.deepEqual(Object.keys(byName).sort(), [corePkg.name, reactPkg.name].sort());

  const files = (name) => byName[name].files.map((f) => f.path).sort();
  const expected = expectedPackFiles(fileURLToPath(repo));
  assert.deepEqual(Object.keys(expected).sort(), [corePkg.name, reactPkg.name].sort());
  assert.deepEqual(files(corePkg.name), expected[corePkg.name].files);
  assert.deepEqual(files(reactPkg.name), expected[reactPkg.name].files);

  // The list itself: dist/ with the licence files and the standalone content script plus the README and package.json,
  // and the React wrapper's six files.
  for (const file of ['dist/LICENSE', 'dist/NOTICE', 'dist/THIRD-PARTY-NOTICES.md', 'dist/standalone/smooth-content.js', 'README.md', 'package.json']) {
    assert.ok(expected[corePkg.name].files.includes(file), file);
  }
  assert.ok(expected[corePkg.name].files.every((f) => f === 'README.md' || f === 'package.json' || f.startsWith('dist/')));
  assert.deepEqual(expected[reactPkg.name].files, ['LICENSE', 'NOTICE', 'README.md', 'index.d.ts', 'index.js', 'package.json']);

  // The tarball names the release workflow uploads: hnanh90-<package>-<version>.tgz.
  assert.equal(byName[corePkg.name].filename, `hnanh90-smooth-editor-${corePkg.version}.tgz`);
  assert.equal(byName[reactPkg.name].filename, `hnanh90-smooth-editor-react-${reactPkg.version}.tgz`);
  assert.equal(expected[corePkg.name].tarball, byName[corePkg.name].filename);
  assert.equal(expected[reactPkg.name].tarball, byName[reactPkg.name].filename);

  // postpack removed the copies that prepack made.
  for (const file of ['LICENSE', 'NOTICE']) assert.ok(!existsSync(new URL(file, react)), `packages/react/${file} is left over`);
});

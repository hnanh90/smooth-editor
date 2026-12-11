// Checks what `npm pack` puts into the two npm packages (a dry run at the repository root, as the release packs them):
// the core ships dist/ (the licence files included) and its package.json; the React wrapper ships index.js,
// index.d.ts, its package.json, and the repository's LICENSE and NOTICE, which its prepack script copies in and its
// postpack script removes again. Skipped without dist/ (`npm run build`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';

const core = new URL('packages/core/', repo);
const react = new URL('packages/react/', repo);
const dist = new URL('dist/', core);
const skip = existsSync(fileURLToPath(dist)) ? false : 'dist/ is missing: run `npm run build` first';
const pkgOf = (dir) => JSON.parse(readFileSync(new URL('package.json', dir), 'utf8'));

/** Every file under a folder, as `/`-separated paths relative to it. */
const walk = (dir, prefix = '') =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(new URL(`${d.name}/`, dir), `${prefix}${d.name}/`) : [`${prefix}${d.name}`],
  );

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

test('npm pack: the core ships dist/ and package.json; the React wrapper its files plus LICENSE and NOTICE', { skip }, () => {
  const results = packDryRun();
  const byName = Object.fromEntries(results.map((r) => [r.name, r]));
  const corePkg = pkgOf(core);
  const reactPkg = pkgOf(react);
  assert.deepEqual(Object.keys(byName).sort(), [corePkg.name, reactPkg.name].sort());

  const files = (name) => byName[name].files.map((f) => f.path).sort();
  const coreFiles = files(corePkg.name);
  assert.deepEqual(coreFiles, [...walk(dist).map((f) => `dist/${f}`), 'package.json'].sort());
  for (const file of ['dist/LICENSE', 'dist/NOTICE', 'dist/THIRD-PARTY-NOTICES.md', 'dist/standalone/smooth-content.js']) {
    assert.ok(coreFiles.includes(file), file);
  }
  assert.deepEqual(files(reactPkg.name), ['LICENSE', 'NOTICE', 'index.d.ts', 'index.js', 'package.json']);

  // The tarball names the release workflow uploads: hnanh90-<package>-<version>.tgz.
  assert.equal(byName[corePkg.name].filename, `hnanh90-smooth-editor-${corePkg.version}.tgz`);
  assert.equal(byName[reactPkg.name].filename, `hnanh90-smooth-editor-react-${reactPkg.version}.tgz`);

  // postpack removed the copies that prepack made.
  for (const file of ['LICENSE', 'NOTICE']) assert.ok(!existsSync(new URL(file, react)), `packages/react/${file} is left over`);
});

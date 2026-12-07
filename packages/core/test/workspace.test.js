// Checks the npm workspaces against each other (the root package.json and every workspace's): one version, core's,
// everywhere; dependencies between workspaces pinned to it; every package private and Apache-2.0 until publishing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { repo } from './paths.js';

const json = (rel) => JSON.parse(readFileSync(new URL(rel, repo), 'utf8'));
const root = json('package.json');
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

/** The workspace folders: the listed paths, with a trailing `/*` expanded over the folders that have a package.json. */
function workspaceDirs() {
  return root.workspaces.flatMap((entry) => {
    if (!entry.endsWith('/*')) return [entry];
    const base = entry.slice(0, -2);
    return readdirSync(new URL(`${base}/`, repo), { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(new URL(`${base}/${d.name}/package.json`, repo)))
      .map((d) => `${base}/${d.name}`);
  });
}

const workspaces = workspaceDirs().map((dir) => ({ dir, pkg: json(`${dir}/package.json`) }));
const core = workspaces.find((w) => w.dir === 'packages/core').pkg;

test('the root package is private, Apache-2.0, and lists every workspace explicitly or under packages/*', () => {
  assert.equal(root.private, true);
  assert.equal(root.license, 'Apache-2.0');
  for (const entry of root.workspaces) {
    assert.ok(entry === 'packages/*' || !entry.includes('*'), `${entry}: samples are listed one by one`);
    if (!entry.includes('*')) assert.ok(existsSync(new URL(`${entry}/package.json`, repo)), `${entry} has a package.json`);
  }
  for (const field of DEPENDENCY_FIELDS) assert.equal(root[field], undefined, `the root has no ${field}`);
});

test('every workspace is private, Apache-2.0 and at the core version', () => {
  assert.ok(workspaces.length >= 2, workspaces.map((w) => w.dir).join(', '));
  assert.equal(new Set(workspaces.map((w) => w.pkg.name)).size, workspaces.length, 'unique names');
  for (const { dir, pkg } of workspaces) {
    assert.equal(pkg.private, true, `${dir}: private`);
    assert.equal(pkg.license, 'Apache-2.0', `${dir}: license`);
    assert.equal(pkg.version, core.version, `${dir}: version`);
  }
});

test('dependencies between workspaces are pinned to the core version', () => {
  const names = new Set(workspaces.map((w) => w.pkg.name));
  let internal = 0;
  for (const { dir, pkg } of workspaces) {
    for (const field of DEPENDENCY_FIELDS) {
      for (const [name, spec] of Object.entries(pkg[field] ?? {})) {
        if (!names.has(name)) continue;
        internal++;
        assert.equal(spec, core.version, `${dir} ${field}.${name}`);
      }
    }
  }
  assert.ok(internal > 0, 'the samples depend on the core');
});

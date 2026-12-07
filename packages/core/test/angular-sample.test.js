// The Angular sample (samples/web/angular) is not an npm workspace and has no tests of its own here (its workflow,
// .github/workflows/angular-sample.yml, builds it). These checks read its files and the README only: no Angular
// dependency. The README's copy-paste directive must stay the sample's file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { repo } from './paths.js';

const sample = new URL('samples/web/angular/', repo);
const json = (url) => JSON.parse(readFileSync(url, 'utf8'));
const pkg = json(new URL('package.json', sample));
const core = json(new URL('packages/core/package.json', repo));
const root = json(new URL('package.json', repo));
const angular = json(new URL('angular.json', sample));
const project = angular.projects[pkg.name];

test('the Angular sample stays out of the workspaces and is private, Apache-2.0, at the core version', () => {
  // npm matches a workspace entry against folder paths: `samples/**` or `samples/web/*` would take the sample in.
  for (const entry of root.workspaces) {
    const glob = entry.replace(/^\.\//, '').replace(/\/+$/, '');
    assert.equal(path.posix.matchesGlob('samples/web/angular', glob), false, `the workspace entry ${entry} covers it`);
  }
  assert.equal(pkg.private, true);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.version, core.version);
});

test('the Angular sample pins its dependencies and uses the core\'s TypeScript', () => {
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const [name, spec] of Object.entries(deps)) assert.match(spec, /^\d+\.\d+\.\d+$/, `${name}: exact version`);
  assert.equal(deps.typescript, core.devDependencies.typescript);
  // It imports the core from the repository root's node_modules (the workspace link), not from npm.
  assert.equal(deps[core.name], undefined);
});

test('the Angular sample runs no install scripts, has the CLI cache off and serves on port 5184', () => {
  const npmrc = readFileSync(new URL('.npmrc', sample), 'utf8');
  assert.match(npmrc, /^ignore-scripts=true$/m);
  assert.equal(angular.cli.cache.enabled, false);
  assert.equal(angular.cli.analytics, false);
  assert.deepEqual(project.architect.serve.options, { host: '127.0.0.1', port: 5184 });
});

test('the README\'s Angular directive is the sample\'s file, character for character', () => {
  const file = 'src/app/smooth-editor-value-accessor.ts';
  const code = readFileSync(new URL(file, sample), 'utf8');
  const readme = readFileSync(new URL('README.md', repo), 'utf8');
  const start = readme.indexOf('\n## Angular (preview)\n');
  assert.ok(start >= 0, 'README has an Angular section');
  const section = readme.slice(start, readme.indexOf('\n## ', start + 1));
  const blocks = [...section.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  const directive = blocks.filter((block) => block.startsWith(`// ${file.split('/').pop()}:`));
  assert.equal(directive.length, 1, 'one directive block');
  assert.equal(directive[0], code);
});

test('the Angular sample\'s images are the vanilla samples\' images', () => {
  // Angular's assets must be inside its workspace, so public/ holds copies of samples/web/vanilla/images.
  const vanilla = new URL('samples/web/vanilla/images/', repo);
  const copies = new URL('public/', sample);
  const names = readdirSync(vanilla).sort();
  assert.deepEqual(readdirSync(copies).sort(), names);
  for (const name of names) {
    assert.ok(readFileSync(new URL(name, copies)).equals(readFileSync(new URL(name, vanilla))), name);
  }
});

// Checks the npm workspaces against each other (the root package.json and every workspace's): one version, core's,
// everywhere; dependencies between workspaces pinned to it; Apache-2.0 everywhere. The packages under packages/ are
// published under the @hnanh90 scope with full metadata (one repository URL, also the NuGet package's); the root
// and the samples stay private. No tracked file names an old package name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';
import { check, readVersions } from '../../../scripts/lib/release.mjs';

const json = (rel) => JSON.parse(readFileSync(new URL(rel, repo), 'utf8'));
const root = json('package.json');
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
/** The published packages: folder → npm name. */
const PUBLISHED = { 'packages/core': '@hnanh90/smooth-editor', 'packages/react': '@hnanh90/smooth-editor-react' };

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
const published = workspaces.filter((w) => w.dir.startsWith('packages/'));
const samples = workspaces.filter((w) => !w.dir.startsWith('packages/'));

/** A git URL without the `git+` prefix and the `.git` suffix: https://github.com/<owner>/<repo>. */
const normalizeRepoUrl = (url) => url.replace(/^git\+/, '').replace(/\.git$/, '');

test('the root package is private, Apache-2.0, and lists every workspace explicitly or under packages/*', () => {
  assert.equal(root.private, true);
  assert.equal(root.license, 'Apache-2.0');
  for (const entry of root.workspaces) {
    assert.ok(entry === 'packages/*' || !entry.includes('*'), `${entry}: samples are listed one by one`);
    if (!entry.includes('*')) assert.ok(existsSync(new URL(`${entry}/package.json`, repo)), `${entry} has a package.json`);
  }
  for (const field of DEPENDENCY_FIELDS) assert.equal(root[field], undefined, `the root has no ${field}`);
  assert.ok(root.engines?.node, 'the root names the Node versions of the development toolchain');
});

test('every workspace is Apache-2.0 and at the core version', () => {
  assert.ok(workspaces.length >= 2, workspaces.map((w) => w.dir).join(', '));
  assert.equal(new Set(workspaces.map((w) => w.pkg.name)).size, workspaces.length, 'unique names');
  for (const { dir, pkg } of workspaces) {
    assert.equal(pkg.license, 'Apache-2.0', `${dir}: license`);
    assert.equal(pkg.version, core.version, `${dir}: version`);
  }
});

// The lockstep beyond the workspaces: scripts/lib/release.mjs lists every place that carries the version (the
// lockfiles, the NuGet package, the Angular sample, the version strings of the README) and `npm run release:check`
// runs the same check. release.test.js tests the tool itself.
test('every place that carries the version agrees: workspaces, lockfiles, NuGet, the Angular sample', () => {
  const places = readVersions(fileURLToPath(repo));
  for (const dir of [...workspaces.map((w) => w.dir), 'samples/web/angular']) {
    assert.ok(places.some((p) => p.file === `${dir}/package.json` && p.where === 'version'), `${dir}/package.json`);
  }
  for (const file of ['package-lock.json', 'samples/web/angular/package-lock.json', 'src/SmoothEditor/SmoothEditor.csproj']) {
    assert.ok(places.some((p) => p.file === file), file);
  }
  for (const p of places) assert.equal(p.version, core.version, `${p.file}: ${p.where}`);
  assert.deepEqual(check(fileURLToPath(repo)), []);
});

test('the packages under packages/ are the @hnanh90 packages, public, with full metadata', () => {
  assert.deepEqual(published.map((w) => w.dir).sort(), Object.keys(PUBLISHED).sort());
  const csproj = readFileSync(new URL('src/SmoothEditor/SmoothEditor.csproj', repo), 'utf8');
  const nugetRepo = /<RepositoryUrl>([^<]+)<\/RepositoryUrl>/.exec(csproj)?.[1];
  assert.ok(nugetRepo, 'SmoothEditor.csproj has a RepositoryUrl');
  const url = normalizeRepoUrl(nugetRepo);
  assert.match(url, /^https:\/\/github\.com\/[^/]+\/[^/]+$/, 'a GitHub repository URL');
  assert.match(csproj, new RegExp(`<PackageProjectUrl>${url.replaceAll('.', '\\.')}</PackageProjectUrl>`));

  for (const { dir, pkg } of published) {
    assert.equal(pkg.name, PUBLISHED[dir], `${dir}: name`);
    assert.equal(pkg.private, undefined, `${dir}: not private`);
    assert.deepEqual(pkg.publishConfig, { access: 'public' }, `${dir}: publishConfig`);
    // npm checks the provenance of a publish against this URL: it must be the repository's, in npm's git+ form.
    assert.deepEqual(pkg.repository, { type: 'git', url: `git+${url}.git`, directory: dir }, `${dir}: repository`);
    assert.ok(pkg.homepage === url || pkg.homepage.startsWith(`${url}#`), `${dir}: homepage ${pkg.homepage}`);
    assert.equal(pkg.bugs, `${url}/issues`, `${dir}: bugs`);
    assert.ok(Array.isArray(pkg.keywords) && pkg.keywords.length > 0, `${dir}: keywords`);
    assert.ok(typeof pkg.author === 'string' && pkg.author.trim() !== '', `${dir}: author`);
    assert.doesNotMatch(pkg.author, /@|</, `${dir}: author without an e-mail address`);
    assert.ok(typeof pkg.description === 'string' && pkg.description.trim() !== '', `${dir}: description`);
    // engines describes the development toolchain (jsdom): it stays on the root, not on what consumers install.
    assert.equal(pkg.engines, undefined, `${dir}: no engines`);
  }
});

test('the samples stay private', () => {
  assert.ok(samples.length >= 2, samples.map((w) => w.dir).join(', '));
  for (const { dir, pkg } of samples) {
    assert.equal(pkg.private, true, `${dir}: private`);
    assert.equal(pkg.publishConfig, undefined, `${dir}: no publishConfig`);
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

// The old package names, spelled as a pattern so that this file does not match: the provisional unscoped names
// (smooth-editor- followed by js or react) and the first scope (the one before @hnanh90, with core and react in it),
// including their tarball names. The current names do not match: @hnanh90/smooth-editor-react has a slash before
// "smooth-editor-", and the tarballs hnanh90-smooth-editor-<version>.tgz and hnanh90-smooth-editor-react-<version>.tgz
// a hyphen.
const OLD_NAMES = /[@]smooth-editor(?!\w)|(?<![\w-]|@hnanh90\/)smooth-editor-(?:js|react|core)(?!\w)/;
const tracked = spawnSync('git', ['ls-files', '-z'], { cwd: fileURLToPath(repo), encoding: 'utf8' });
const noGit = tracked.status === 0 ? false : 'not a git checkout (git ls-files failed)';

test('the old-name pattern matches the old names, not the current names or their tarball names', () => {
  // The old names are assembled here, so this file itself never contains them.
  const old = (suffix) => ['smooth', 'editor', suffix].join('-');
  const scope = ['@smooth', 'editor'].join('-');
  for (const text of [
    `import '${old('js')}/element';`,
    `'${old('react')}'`,
    `"${old('js')}": "0.1.0"`,
    `"${old('react')}": "0.1.0"`,
    `${old('js')}.`,
    `${old('js')}-0.2.0.tgz`,
    `npm install ${old('react')}`,
    `node_modules/${old('react')}`,
    `${scope}/core`,
    `import '${scope}/core/element';`,
    `@import '${scope}/core/styles/smooth-editor.css';`,
    `"${scope}/react": "0.1.0"`,
    `${scope}/angular`,
    `node_modules/${scope}/core`,
    `the ${scope} scope`,
    `${old('core')}-0.1.0.tgz`,
    `${old('react')}-0.1.0.tgz`,
  ]) {
    assert.match(text, OLD_NAMES, text);
  }
  for (const text of [
    '@hnanh90/smooth-editor',
    "import '@hnanh90/smooth-editor/element';",
    '"@hnanh90/smooth-editor/vue"',
    "@import '@hnanh90/smooth-editor/styles/smooth-editor.css';",
    '"@hnanh90/smooth-editor-react": "0.1.0"',
    "from '@hnanh90/smooth-editor-react';",
    '@hnanh90/smooth-editor-angular',
    'node_modules/@hnanh90/smooth-editor-react',
    'hnanh90-smooth-editor-0.1.0.tgz',
    'hnanh90-smooth-editor-react-0.1.0.tgz',
    '`hnanh90-smooth-editor-react-${version}.tgz`',
    'https://github.com/hnanh90/smooth-editor',
    'smooth-editor-workspace',
    'smooth-editor-sample-react',
    '<smooth-editor>',
    'smooth-editor.js',
    old('jsx'),
  ]) {
    assert.doesNotMatch(text, OLD_NAMES, text);
  }
});

test('no tracked text file uses an old package name (lockfiles left out)', { skip: noGit }, () => {
  const files = tracked.stdout
    .split('\0')
    .filter((file) => file && !/(?:^|\/)package-lock\.json$/.test(file));
  assert.ok(files.length > 100, `${files.length} tracked files`);
  const hits = [];
  for (const file of files) {
    const url = new URL(file, repo);
    if (!existsSync(url)) continue; // deleted in the working tree
    const bytes = readFileSync(url);
    if (bytes.includes(0)) continue; // binary
    const lines = bytes.toString('utf8').split('\n');
    lines.forEach((line, i) => {
      if (OLD_NAMES.test(line)) hits.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(hits, [], 'use @hnanh90/smooth-editor and @hnanh90/smooth-editor-react');
});

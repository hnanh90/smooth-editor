// Checks the npm workspaces against each other (the root package.json and every workspace's): one version, core's,
// everywhere; dependencies between workspaces pinned to it; Apache-2.0 everywhere. The packages under packages/ are
// published under the @smooth-editor scope with full metadata (one repository URL, also the NuGet package's); the
// root and the samples stay private. No tracked file names the provisional package names of before the scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';

const json = (rel) => JSON.parse(readFileSync(new URL(rel, repo), 'utf8'));
const root = json('package.json');
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
/** The published packages: folder → npm name. */
const PUBLISHED = { 'packages/core': '@smooth-editor/core', 'packages/react': '@smooth-editor/react' };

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

test('the packages under packages/ are the @smooth-editor packages, public, with full metadata', () => {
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

// The names the packages had before the @smooth-editor scope (spelled as a pattern, so this file does not match).
// Neither is followed by a word character. The React one is not followed by a hyphen either: the new tarball name
// smooth-editor-react-<version>.tgz is not an old name.
const PROVISIONAL = /smooth-editor-(?:js(?!\w)|react(?![\w-]))/;
const tracked = spawnSync('git', ['ls-files', '-z'], { cwd: fileURLToPath(repo), encoding: 'utf8' });
const noGit = tracked.status === 0 ? false : 'not a git checkout (git ls-files failed)';

test('the provisional-name pattern matches the old names, not the tarball names', () => {
  // The old names are assembled here, so this file itself never contains them.
  const old = (suffix) => ['smooth', 'editor', suffix].join('-');
  for (const text of [`import '${old('js')}/element';`, `'${old('react')}'`, `"${old('js')}": "0.1.0"`, `${old('js')}.`, `${old('js')}-0.2.0.tgz`]) {
    assert.match(text, PROVISIONAL, text);
  }
  for (const text of [
    'smooth-editor-react-0.1.0.tgz',
    'smooth-editor-core-0.1.0.tgz',
    '`smooth-editor-react-${version}.tgz`',
    '@smooth-editor/core',
    '@smooth-editor/react',
    'smooth-editor-sample-react',
    old('jsx'),
  ]) {
    assert.doesNotMatch(text, PROVISIONAL, text);
  }
});

test('no tracked text file uses a provisional package name (lockfiles left out)', { skip: noGit }, () => {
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
      if (PROVISIONAL.test(line)) hits.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(hits, [], 'use @smooth-editor/core and @smooth-editor/react');
});

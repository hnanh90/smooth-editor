// The release tooling (scripts/lib/release.mjs and the CLI scripts/release.mjs): the lockstep version of every package,
// the CHANGELOG rules and the tag rules, and the checks of the packed tarballs and .nupkg. Everything that writes runs
// on a temporary copy of the files; the real repository is only read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';
import {
  bump,
  check,
  expectedPackFiles,
  notes,
  parseChangelog,
  readTarball,
  readVersions,
  readZip,
  verifyArtifacts,
} from '../../../scripts/lib/release.mjs';

const root = fileURLToPath(repo);
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const write = (dir, rel, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
};
const tmp = (t, prefix) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

/** The files that carry a version, as they are in the repository. */
const VERSIONED = [
  'package.json',
  'package-lock.json',
  'packages/core/package.json',
  'packages/react/package.json',
  'samples/web/vue/package.json',
  'samples/web/react/package.json',
  'samples/web/angular/package.json',
  'samples/web/angular/package-lock.json',
  'src/SmoothEditor/SmoothEditor.csproj',
  'README.md',
  'packages/core/README.md',
  'packages/react/README.md',
  'src/SmoothEditor/README.md',
];

const CHANGELOG = `# Changelog

Text before the first section.

## [Unreleased]

### Added

- Something new.

## [8.0.0] - 2026-03-04

### Added

- **JS:** a thing.

### Fixed

- A bug.

## [7.0.0] - 2026-01-02

First release.

[Unreleased]: https://github.com/hnanh90/smooth-editor/compare/v8.0.0...HEAD
[8.0.0]: https://github.com/hnanh90/smooth-editor/compare/v7.0.0...v8.0.0
[7.0.0]: https://github.com/hnanh90/smooth-editor/releases/tag/v7.0.0
`;

/** A copy of the versioned files, with a CHANGELOG that has a dated section for the current version. */
function copy(t) {
  const dir = tmp(t, 'se-release-');
  for (const rel of VERSIONED) write(dir, rel, read(root, rel));
  const { version } = JSON.parse(read(dir, 'packages/core/package.json'));
  write(dir, 'CHANGELOG.md', CHANGELOG.replace('## [8.0.0] - 2026-03-04', `## [${version}] - 2026-03-04`));
  return { dir, version };
}

const mismatches = (dir, tag) => check(dir, tag, { git: () => ({ status: 1, stdout: '' }) });

// --- readVersions ----------------------------------------------------------------------------------

test('readVersions finds every place that carries the version, and they all agree', () => {
  const places = readVersions(root);
  const core = JSON.parse(read(root, 'packages/core/package.json')).version;
  assert.match(core, /^\d+\.\d+\.\d+$/);
  for (const p of places) assert.equal(p.version, core, `${p.file}: ${p.where}`);
  const at = (file, where) => places.some((p) => p.file === file && (where === undefined || p.where === where));
  // The workspaces and their internal dependencies.
  for (const dir of ['packages/core', 'packages/react', 'samples/web/vue', 'samples/web/react', 'samples/web/angular']) {
    assert.ok(at(`${dir}/package.json`, 'version'), `${dir}: version`);
  }
  assert.ok(at('packages/react/package.json', 'peerDependencies.@hnanh90/smooth-editor'));
  assert.ok(at('packages/react/package.json', 'devDependencies.@hnanh90/smooth-editor'));
  assert.ok(at('samples/web/react/package.json', 'dependencies.@hnanh90/smooth-editor-react'));
  assert.ok(at('samples/web/vue/package.json', 'dependencies.@hnanh90/smooth-editor'));
  // The root lockfile, the Angular sample and its lockfile, the NuGet package and the README.
  assert.ok(at('package-lock.json', 'packages["packages/core"].version'));
  assert.ok(at('package-lock.json', 'packages["packages/react"].peerDependencies.@hnanh90/smooth-editor'));
  assert.ok(at('samples/web/angular/package-lock.json', 'version'));
  assert.ok(at('samples/web/angular/package-lock.json', 'packages[""].version'));
  assert.ok(at('src/SmoothEditor/SmoothEditor.csproj'));
  assert.ok(at('README.md'), 'README.md: the version of the CDN URLs');
  assert.ok(at('packages/core/README.md'), 'packages/core/README.md: the version of the CDN URLs');
});

test('the repository passes the version check (what CI runs through npm test)', () => {
  assert.deepEqual(check(root), []);
});

// --- check -----------------------------------------------------------------------------------------

test('check names each place that disagrees with the core version', (t) => {
  const { dir, version } = copy(t);
  assert.deepEqual(mismatches(dir), []);
  const tamper = (rel, from, to) => write(dir, rel, read(dir, rel).replace(from, to));
  tamper('src/SmoothEditor/SmoothEditor.csproj', `<Version>${version}</Version>`, '<Version>9.9.9</Version>');
  tamper('samples/web/angular/package-lock.json', `"version": "${version}"`, '"version": "9.9.8"');
  const react = JSON.parse(read(dir, 'packages/react/package.json'));
  react.peerDependencies['@hnanh90/smooth-editor'] = '9.9.7';
  write(dir, 'packages/react/package.json', `${JSON.stringify(react, null, 2)}\n`);
  tamper('README.md', `@hnanh90/smooth-editor@${version}/`, '@hnanh90/smooth-editor@9.9.6/');
  const lock = JSON.parse(read(dir, 'package-lock.json'));
  lock.packages['samples/web/vue'].version = '9.9.5';
  write(dir, 'package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);

  const problems = mismatches(dir);
  const has = (file, where, found) =>
    assert.ok(
      problems.some((p) => p.startsWith(`${file}: ${where}`) && p.includes(` is "${found}", expected`)),
      `${file} ${where}\n${problems.join('\n')}`,
    );
  has('src/SmoothEditor/SmoothEditor.csproj', 'line ', '9.9.9');
  has('samples/web/angular/package-lock.json', 'version', '9.9.8');
  has('packages/react/package.json', 'peerDependencies.@hnanh90/smooth-editor', '9.9.7');
  has('README.md', 'line ', '9.9.6');
  has('package-lock.json', 'packages["samples/web/vue"].version', '9.9.5');
  // Exactly those: no place is reported twice or wrongly.
  assert.equal(problems.length, 5, problems.join('\n'));
});

test('check rejects a core version that is not X.Y.Z', (t) => {
  const { dir } = copy(t);
  const core = JSON.parse(read(dir, 'packages/core/package.json'));
  core.version = '1.2';
  write(dir, 'packages/core/package.json', `${JSON.stringify(core, null, 2)}\n`);
  assert.ok(mismatches(dir).some((p) => p.includes('is not X.Y.Z')));
});

test('check wants a CHANGELOG that starts with an undated [Unreleased]', (t) => {
  const { dir, version } = copy(t);
  fs.rmSync(path.join(dir, 'CHANGELOG.md'));
  assert.ok(mismatches(dir).some((p) => p.includes('CHANGELOG.md does not exist')));
  write(dir, 'CHANGELOG.md', `# Changelog\n\n## [${version}] - 2026-01-02\n\nText.\n`);
  assert.ok(mismatches(dir).some((p) => p.includes('must be "## [Unreleased]"')));
  write(dir, 'CHANGELOG.md', `# Changelog\n\n## [Unreleased] - 2026-01-02\n\nText.\n`);
  assert.ok(mismatches(dir).some((p) => p.includes('must be "## [Unreleased]"')));
  write(dir, 'CHANGELOG.md', `# Changelog\n\n## [Unreleased]\n\n## Version ${version}\n\nText.\n`);
  assert.ok(mismatches(dir).some((p) => p.includes('is not "## [X.Y.Z] - YYYY-MM-DD"')));
});

test('check with a tag: the format, the version, and a dated CHANGELOG section', (t) => {
  const { dir, version } = copy(t);
  assert.deepEqual(mismatches(dir, `v${version}`), []);
  assert.ok(mismatches(dir, version).some((p) => p.includes('is not vX.Y.Z')), 'no v');
  assert.ok(mismatches(dir, `v${version}-rc.1`).some((p) => p.includes('is not vX.Y.Z')), 'a prerelease');
  assert.ok(mismatches(dir, 'v9.9.9').some((p) => p.includes(`expected "v${version}"`)), 'another version');

  const changelog = (text) => write(dir, 'CHANGELOG.md', text);
  const undated = CHANGELOG.replace('## [8.0.0] - 2026-03-04', `## [${version}]`);
  changelog(undated);
  assert.ok(mismatches(dir, `v${version}`).some((p) => p.includes('has no date')));
  changelog(CHANGELOG.replace('## [8.0.0] - 2026-03-04', '## [9.9.9] - 2026-03-04'));
  assert.ok(mismatches(dir, `v${version}`).some((p) => p.includes(`no section "## [${version}] - YYYY-MM-DD"`)));
  changelog(CHANGELOG.replace('## [8.0.0] - 2026-03-04', `## [${version}] - 2026-02-30`));
  assert.ok(mismatches(dir, `v${version}`).some((p) => p.includes('not a real date')));
  changelog(`# Changelog\n\n## [Unreleased]\n\n## [${version}] - 2026-03-04\n\n[Unreleased]: https://example.com\n`);
  assert.ok(mismatches(dir, `v${version}`).some((p) => p.includes('is empty')));
});

test('check with a tag: the tagged commit must be on origin/main (git is mocked)', (t) => {
  const { dir, version } = copy(t);
  const tag = `v${version}`;
  const sha = 'a'.repeat(40);
  /** A git that answers like a repository: which refs exist, and whether the commit is an ancestor. */
  const git = ({ tagRef = true, main = true, ancestor = 0 } = {}) => {
    const calls = [];
    const run = (args) => {
      calls.push(args.join(' '));
      if (args[0] === 'rev-parse' && args.at(-1) === `refs/tags/${tag}^{commit}`) return tagRef ? { status: 0, stdout: `${sha}\n` } : { status: 1, stdout: '' };
      if (args[0] === 'rev-parse' && args.at(-1) === 'refs/remotes/origin/main') return main ? { status: 0, stdout: `${'b'.repeat(40)}\n` } : { status: 1, stdout: '' };
      if (args[0] === 'merge-base') return { status: ancestor, stdout: '' };
      throw new Error(`unexpected git ${args.join(' ')}`);
    };
    run.calls = calls;
    return run;
  };

  const ok = git();
  assert.deepEqual(check(dir, tag, { git: ok }), []);
  assert.ok(ok.calls.includes(`merge-base --is-ancestor ${sha} refs/remotes/origin/main`), ok.calls.join('\n'));

  const notAncestor = check(dir, tag, { git: git({ ancestor: 1 }) });
  assert.equal(notAncestor.length, 1);
  assert.match(notAncestor[0], /is not on origin\/main/);
  assert.match(check(dir, tag, { git: git({ ancestor: 128 }) })[0], /merge-base failed/);
  assert.match(check(dir, tag, { git: git({ main: false }) })[0], /origin\/main not found/);

  // No tag yet (a pull request, a dry run): the ancestry is not asked, unless the workflow requires the tag.
  const noTag = git({ tagRef: false });
  assert.deepEqual(check(dir, tag, { git: noTag }), []);
  assert.ok(!noTag.calls.some((c) => c.startsWith('merge-base')));
  assert.match(check(dir, tag, { git: git({ tagRef: false }), requireTagRef: true })[0], /does not exist in this checkout/);
});

// --- bump ------------------------------------------------------------------------------------------

test('bump writes the version into every place and check agrees afterwards', (t) => {
  const { dir } = copy(t);
  const changed = bump(dir, '3.4.5', { install: false });
  assert.deepEqual(changed, [
    'README.md',
    'package-lock.json',
    'packages/core/README.md',
    'packages/core/package.json',
    'packages/react/package.json',
    'samples/web/angular/package-lock.json',
    'samples/web/angular/package.json',
    'samples/web/react/package.json',
    'samples/web/vue/package.json',
    'src/SmoothEditor/SmoothEditor.csproj',
  ]);
  for (const p of readVersions(dir)) assert.equal(p.version, '3.4.5', `${p.file}: ${p.where}`);
  assert.deepEqual(mismatches(dir), []);

  // Only version numbers changed: the same files with 3.4.5 turned back into the old version are the originals.
  const before = JSON.parse(read(root, 'packages/core/package.json')).version;
  for (const rel of VERSIONED) {
    if (rel === 'package.json') continue;
    assert.equal(read(dir, rel).replaceAll('3.4.5', before), read(root, rel), rel);
  }
  assert.equal(read(dir, 'package.json'), read(root, 'package.json'), 'the root package.json has no version');
  assert.equal(read(dir, 'CHANGELOG.md').includes('3.4.5'), false, 'bump does not touch the CHANGELOG');
});

test('bump keeps what is not a version: dependency ranges, Angular and npm versions', (t) => {
  const { dir } = copy(t);
  bump(dir, '3.4.5', { install: false });
  const lock = JSON.parse(read(dir, 'samples/web/angular/package-lock.json'));
  const angular = JSON.parse(read(root, 'samples/web/angular/package-lock.json'));
  assert.deepEqual(
    Object.keys(lock.packages).filter((k) => k !== '' && lock.packages[k].version !== angular.packages[k].version),
    [],
    'only the sample itself changes in its lockfile',
  );
  const react = JSON.parse(read(dir, 'packages/react/package.json'));
  assert.equal(react.peerDependencies.react, '>=18');
  assert.equal(react.devDependencies['@types/react'], JSON.parse(read(root, 'packages/react/package.json')).devDependencies['@types/react']);
});

test('bump to the current version changes nothing; a bad version is refused', (t) => {
  const { dir, version } = copy(t);
  assert.deepEqual(bump(dir, version, { install: false }), []);
  for (const rel of VERSIONED) assert.equal(read(dir, rel), read(root, rel), rel);
  for (const bad of ['1.2', 'v1.2.3', '1.2.3-rc.1', '', 'latest']) {
    assert.throws(() => bump(dir, bad, { install: false }), /is not a version X\.Y\.Z/, bad);
  }
});

test('bump changes the version strings of the documents: dotnet add package and CDN URLs', (t) => {
  const { dir, version } = copy(t);
  write(dir, 'packages/core/README.md', `<script src="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@${version}/dist/standalone/element.js"></script>\nnpm i @hnanh90/smooth-editor-react@${version}\nnpm i @hnanh90/smooth-editor\n`);
  assert.equal(readVersions(dir).filter((p) => p.file === 'packages/core/README.md').length, 2);
  bump(dir, '3.4.5', { install: false });
  assert.equal(
    read(dir, 'packages/core/README.md'),
    `<script src="https://cdn.jsdelivr.net/npm/@hnanh90/smooth-editor@3.4.5/dist/standalone/element.js"></script>\nnpm i @hnanh90/smooth-editor-react@3.4.5\nnpm i @hnanh90/smooth-editor\n`,
  );
});

// --- CHANGELOG notes -------------------------------------------------------------------------------

test('parseChangelog reads sections, dates and bodies; link references are not part of a body', () => {
  const sections = parseChangelog(CHANGELOG);
  assert.deepEqual(sections.map((s) => [s.name, s.date]), [['Unreleased', null], ['8.0.0', '2026-03-04'], ['7.0.0', '2026-01-02']]);
  assert.equal(sections[0].body, '### Added\n\n- Something new.');
  assert.equal(sections[2].body, 'First release.', 'the last section stops before the link references');
  assert.equal(parseChangelog(CHANGELOG.replaceAll('\n', '\r\n'))[1].body.includes('\r'), false, 'CRLF');
});

test('notes returns the section of a version: first, middle and last', (t) => {
  const dir = tmp(t, 'se-notes-');
  write(dir, 'CHANGELOG.md', CHANGELOG);
  assert.equal(notes(dir, '8.0.0'), '### Added\n\n- **JS:** a thing.\n\n### Fixed\n\n- A bug.');
  assert.equal(notes(dir, '7.0.0'), 'First release.');
  write(dir, 'CHANGELOG.md', '# Changelog\n\n## [3.0.0] - 2026-06-01\n\nNewest.\n\n## [Unreleased]\n\n[Unreleased]: https://example.com\n');
  assert.equal(notes(dir, '3.0.0'), 'Newest.', 'the first section');
});

test('notes fails without a dated section, and falls back to [Unreleased] only for a dry run', (t) => {
  const dir = tmp(t, 'se-notes-');
  write(dir, 'CHANGELOG.md', '# Changelog\n\n## [Unreleased]\n\nFirst public release.\n\n[Unreleased]: https://example.com\n');
  assert.throws(() => notes(dir, '0.1.0'), /no dated section "## \[0\.1\.0\] - YYYY-MM-DD"/);
  assert.equal(notes(dir, '0.1.0', { unreleasedOk: true }), 'First public release.');
  write(dir, 'CHANGELOG.md', '# Changelog\n\n## [0.1.0]\n\nText.\n');
  assert.throws(() => notes(dir, '0.1.0'), /no dated section/, 'an undated section does not count');
  write(dir, 'CHANGELOG.md', '# Changelog\n\n## [0.1.0] - 2026-01-02\n\n[0.1.0]: https://example.com\n');
  assert.throws(() => notes(dir, '0.1.0'), /is empty/);
  fs.rmSync(path.join(dir, 'CHANGELOG.md'));
  assert.throws(() => notes(dir, '0.1.0'), /does not exist/);
});

test('the repository CHANGELOG starts with [Unreleased] and the core version has dated text', () => {
  const sections = parseChangelog(read(root, 'CHANGELOG.md'));
  assert.equal(sections[0].name, 'Unreleased');
  assert.equal(sections[0].date, null);
  const version = JSON.parse(read(root, 'packages/core/package.json')).version;
  const released = sections.find((s) => s.name === version);
  assert.ok(released?.date, `the [${version}] section is dated`);
  assert.ok(released.body.length > 100, 'the release text');
  assert.equal(notes(root, version), released.body);
});

// --- packed files: tarballs and the .nupkg ---------------------------------------------------------

/** A gzipped tar of [path, text] entries (the paths as given: npm's `package/` is part of them). */
function tarGz(entries, { pax = false } = {}) {
  const blocks = [];
  const header = (name, size, type = '0') => {
    const h = Buffer.alloc(512);
    h.write(name.slice(0, 100), 0, 'utf8');
    h.write('0000644\0', 100);
    h.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
    h.write(type, 156);
    h.write('ustar\0' + '00', 257);
    return h;
  };
  const body = (data) => Buffer.concat([data, Buffer.alloc((512 - (data.length % 512)) % 512)]);
  for (const [name, text] of entries) {
    const data = Buffer.from(text);
    if (pax) {
      const record = ` path=${name}\n`;
      let length = record.length + 1;
      while (String(length).length + record.length !== length) length = String(length).length + record.length; // counts its own digits
      const paxData = Buffer.from(`${length}${record}`);
      blocks.push(header('PaxHeader/x', paxData.length, 'x'), body(paxData));
    }
    blocks.push(header(pax ? 'short' : name, data.length), body(data));
  }
  return zlib.gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}

/** A zip with stored entries: [name, text]. */
function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const data = Buffer.from(text);
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(n.length, 26);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, n, data);
    centrals.push(central, n);
    offset += 30 + n.length + data.length;
  }
  const centralBytes = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}

test('readTarball reads npm tarballs, including pax headers for long paths; readZip reads stored entries', () => {
  const files = readTarball(tarGz([['package/package.json', '{"a":1}'], ['package/dist/x.js', 'x']]));
  assert.deepEqual([...files.keys()], ['package.json', 'dist/x.js']);
  assert.equal(files.get('dist/x.js').toString(), 'x');
  const long = `package/dist/${'d'.repeat(120)}/file.js`;
  assert.deepEqual([...readTarball(tarGz([[long, 'y']], { pax: true })).keys()], [long.slice('package/'.length)]);
  assert.throws(() => readTarball(tarGz([['other/file.js', 'x']])), /outside package\//);

  const entries = readZip(zip([['a.txt', 'hello'], ['lib/net10.0/b.dll', 'bin%']]));
  assert.deepEqual([...entries.keys()], ['a.txt', 'lib/net10.0/b.dll']);
  assert.equal(entries.get('a.txt')().toString(), 'hello');
  assert.throws(() => readZip(Buffer.from('not a zip')), /not a zip/);
});

/** A small repository with the files verifyArtifacts compares against, and the artifacts of a correct release. */
function artifacts(t) {
  const dir = tmp(t, 'se-artifacts-');
  const version = '3.4.5';
  const url = 'https://github.com/hnanh90/smooth-editor';
  const commit = 'c0ffee'.repeat(6) + 'abcd';
  write(dir, 'LICENSE', 'the licence\n');
  write(dir, 'NOTICE', 'the notice\n');
  write(dir, 'packages/core/README.md', 'the core README\n');
  write(dir, 'packages/react/README.md', 'the React README\n');
  write(dir, 'src/SmoothEditor/README.md', 'the NuGet README\n');
  write(dir, 'README.md', 'the full README (in no package)\n');
  const pkg = (name, directory) => `${JSON.stringify({ name, version, repository: { type: 'git', url: `git+${url}.git`, directory } })}`;
  write(dir, 'packages/core/package.json', pkg('@hnanh90/smooth-editor', 'packages/core'));
  write(dir, 'packages/react/package.json', pkg('@hnanh90/smooth-editor-react', 'packages/react'));
  for (const f of ['index.js', 'LICENSE', 'NOTICE', 'standalone/element.js']) write(dir, `packages/core/dist/${f}`, f === 'LICENSE' ? 'the licence\n' : f === 'NOTICE' ? 'the notice\n' : '// js');

  const out = path.join(dir, 'out');
  fs.mkdirSync(out);
  const coreFiles = [['package/package.json', read(dir, 'packages/core/package.json')], ...expectedPackFiles(dir)['@hnanh90/smooth-editor'].files
    .filter((f) => f !== 'package.json')
    .map((f) => [`package/${f}`, read(dir, `packages/core/${f}`)])];
  const reactFiles = [
    ['package/package.json', read(dir, 'packages/react/package.json')],
    ['package/index.js', '// react'],
    ['package/index.d.ts', '// types'],
    ['package/README.md', 'the React README\n'],
    ['package/LICENSE', 'the licence\n'],
    ['package/NOTICE', 'the notice\n'],
  ];
  const nuspec = `<?xml version="1.0"?><package><metadata><id>SmoothEditor</id><version>${version}</version><projectUrl>${url}</projectUrl><repository type="git" url="${url}.git" commit="${commit}" /></metadata></package>`;
  const nupkgFiles = [
    ['SmoothEditor.nuspec', nuspec],
    ['README.md', 'the NuGet README\n'],
    ...['LICENSE', 'NOTICE', 'THIRD-PARTY-NOTICES.md', 'lib/net10.0/SmoothEditor.dll', 'staticwebassets/smooth-editor.js', 'staticwebassets/smooth-editor.css', 'staticwebassets/smooth-content.js', 'staticwebassets/smooth-content.css'].map((f) => [f, f]),
  ];
  const put = (name, bytes) => fs.writeFileSync(path.join(out, name), bytes);
  put(`hnanh90-smooth-editor-${version}.tgz`, tarGz(coreFiles));
  put(`hnanh90-smooth-editor-react-${version}.tgz`, tarGz(reactFiles));
  put(`SmoothEditor.${version}.nupkg`, zip(nupkgFiles));
  return { dir, out, version, commit, coreFiles, reactFiles, nupkgFiles, put };
}

test('verifyArtifacts accepts the tarballs and the .nupkg of a correct release', (t) => {
  const { dir, out, commit } = artifacts(t);
  assert.deepEqual(verifyArtifacts(dir, out), []);
  assert.deepEqual(verifyArtifacts(dir, out, { commit }), []);
});

test('verifyArtifacts reports a missing file, an extra file, a missing LICENSE and a wrong licence text', (t) => {
  const a = artifacts(t);
  const react = `hnanh90-smooth-editor-react-${a.version}.tgz`;
  const core = `hnanh90-smooth-editor-${a.version}.tgz`;

  // npm did not run prepack: no LICENSE and NOTICE in the React tarball.
  a.put(react, tarGz(a.reactFiles.filter(([n]) => !/LICENSE|NOTICE/.test(n))));
  assert.deepEqual(verifyArtifacts(a.dir, a.out), [`${react}: missing LICENSE`, `${react}: missing NOTICE`]);

  // An extra file, and a licence that is not the repository's.
  a.put(react, tarGz([...a.reactFiles.filter(([n]) => n !== 'package/LICENSE'), ['package/LICENSE', 'another licence\n'], ['package/test/x.js', 'x']]));
  assert.deepEqual(verifyArtifacts(a.dir, a.out), [`${react}: unexpected test/x.js`, `${react}: LICENSE differs from the repository's LICENSE`]);

  // The core misses a dist file and carries a stray one.
  a.put(react, tarGz(a.reactFiles));
  a.put(core, tarGz([...a.coreFiles.filter(([n]) => n !== 'package/dist/index.js'), ['package/src/index.js', 'x']]));
  assert.deepEqual(verifyArtifacts(a.dir, a.out), [`${core}: missing dist/index.js`, `${core}: unexpected src/index.js`]);
});

test('verifyArtifacts reports the wrong name or version inside a tarball, and a missing tarball', (t) => {
  const a = artifacts(t);
  const core = `hnanh90-smooth-editor-${a.version}.tgz`;
  const wrong = JSON.stringify({ name: '@hnanh90/smooth-editor-js', version: '0.0.1' });
  a.put(core, tarGz([['package/package.json', wrong], ...a.coreFiles.filter(([n]) => n !== 'package/package.json')]));
  const problems = verifyArtifacts(a.dir, a.out);
  assert.ok(problems.some((p) => p === `${core}: package.json name is "@hnanh90/smooth-editor-js", expected "@hnanh90/smooth-editor"`), problems.join('\n'));
  assert.ok(problems.some((p) => p === `${core}: package.json version is "0.0.1", expected "${a.version}"`));
  fs.rmSync(path.join(a.out, core));
  assert.ok(verifyArtifacts(a.dir, a.out).some((p) => p.startsWith(`${core}: not found`)));
});

test('verifyArtifacts checks the README of each npm tarball against its package', (t) => {
  const a = artifacts(t);
  const react = `hnanh90-smooth-editor-react-${a.version}.tgz`;
  const core = `hnanh90-smooth-editor-${a.version}.tgz`;
  const swap = (files, name, text) => files.map(([n, body]) => (n === name ? [n, text] : [n, body]));
  // The root README is not a package README.
  a.put(react, tarGz(swap(a.reactFiles, 'package/README.md', 'the full README (in no package)\n')));
  a.put(core, tarGz(swap(a.coreFiles, 'package/README.md', 'the full README (in no package)\n')));
  assert.deepEqual(verifyArtifacts(a.dir, a.out), [
    `${core}: README.md differs from packages/core/README.md`,
    `${react}: README.md differs from packages/react/README.md`,
  ]);
  a.put(react, tarGz(a.reactFiles.filter(([n]) => n !== 'package/README.md')));
  a.put(core, tarGz(a.coreFiles.filter(([n]) => n !== 'package/README.md')));
  assert.deepEqual(verifyArtifacts(a.dir, a.out), [`${core}: missing README.md`, `${react}: missing README.md`]);
});

test('verifyArtifacts wants the NuGet README, not the root README, in the .nupkg', (t) => {
  const a = artifacts(t);
  const nupkg = `SmoothEditor.${a.version}.nupkg`;
  a.put(nupkg, zip(a.nupkgFiles.map(([n, body]) => (n === 'README.md' ? [n, 'the full README (in no package)\n'] : [n, body]))));
  assert.deepEqual(verifyArtifacts(a.dir, a.out), [`${nupkg}: README.md differs from src/SmoothEditor/README.md`]);
});

test('verifyArtifacts checks the .nupkg: files, version, repository URL and commit', (t) => {
  const a = artifacts(t);
  const nupkg = `SmoothEditor.${a.version}.nupkg`;
  assert.deepEqual(verifyArtifacts(a.dir, a.out, { commit: 'f'.repeat(40) }), [`${nupkg}: nuspec commit is ${a.commit}, expected ${'f'.repeat(40)}`]);

  const nuspec = a.nupkgFiles[0][1];
  const put = (entries) => a.put(nupkg, zip(entries));
  put(a.nupkgFiles.filter(([n]) => n !== 'README.md' && n !== 'staticwebassets/smooth-editor.js'));
  assert.deepEqual(verifyArtifacts(a.dir, a.out), [`${nupkg}: missing README.md`, `${nupkg}: missing staticwebassets/smooth-editor.js`]);

  put([['SmoothEditor.nuspec', nuspec.replace(`<version>${a.version}`, '<version>0.0.1').replace(' commit="' + a.commit + '"', '').replace('smooth-editor.git', 'other.git')], ...a.nupkgFiles.slice(1)]);
  const problems = verifyArtifacts(a.dir, a.out);
  assert.ok(problems.some((p) => p.includes('nuspec version is "0.0.1"')), problems.join('\n'));
  assert.ok(problems.some((p) => p.includes('nuspec repository url is')));
  assert.ok(problems.some((p) => p.includes('no commit (SourceLink)')));

  fs.rmSync(path.join(a.out, nupkg));
  assert.ok(verifyArtifacts(a.dir, a.out).some((p) => p.startsWith(`${nupkg}: not found`)));
});

// --- the CLI ---------------------------------------------------------------------------------------

const cli = (...args) => spawnSync(process.execPath, [path.join(root, 'scripts/release.mjs'), ...args], { cwd: root, encoding: 'utf8' });

test('the CLI: version, check, notes and usage errors', () => {
  const core = JSON.parse(read(root, 'packages/core/package.json')).version;
  assert.equal(cli('version').stdout.trim(), core);
  const ok = cli('check');
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, new RegExp(`Version ${core.replaceAll('.', '\\.')}`));
  assert.equal(cli('notes', '--dry-run').status, 0);

  // While 0.1.0 is not dated, a tag run must fail; and so must a wrong tag.
  const wrongTag = cli('check', 'v9.9.9');
  assert.equal(wrongTag.status, 1);
  assert.match(wrongTag.stderr, /expected "v/);
  assert.equal(cli('bump').status, 1, 'bump needs a version');
  assert.equal(cli('bump', 'nonsense').status, 1);
  assert.equal(cli('unknown').status, 1);
  assert.equal(cli().status, 1);
  assert.match(cli().stderr, /usage:/);
  assert.equal(cli('verify-artifacts').status, 1);
});

test('the release workflow names the explicit tarballs and no package-name shortcut', () => {
  const yml = read(root, '.github/workflows/release.yml');
  assert.ok(yml.includes('hnanh90-smooth-editor-$VERSION.tgz'));
  assert.ok(yml.includes('hnanh90-smooth-editor-react-$VERSION.tgz'));
  assert.doesNotMatch(yml, /smooth-editor-\$\{/, 'a file name built from a variable');
  // A bare relative path is read by npm as a GitHub shorthand: every tarball argument starts with ./
  const publishLines = yml.split('\n').filter((line) => /(?:^|\s)(?:npm )?(?:publish|dry_run)\b.*\.tgz/.test(line));
  assert.ok(publishLines.length >= 4, 'two dry runs and two publish calls');
  for (const line of publishLines) for (const m of line.matchAll(/"([^"]+\.tgz)"/g)) assert.match(m[1], /^\.\//, m[1]);
  // npm 11 refuses a dry run of a version that is already on npm (a first version published by hand): the dry run
  // skips it, as publish-npm does, and still stops on any npm view error other than a 404.
  const dryRun = /^      - name: npm publish --dry-run\n(?:        .*\n)*/m.exec(yml)?.[0] ?? '';
  assert.match(dryRun, /npm view "\$name@\$VERSION" version/);
  assert.match(dryRun, /\*E404\*\)/);
  assert.match(dryRun, /npm publish --dry-run --access public "\$tarball"/);
  assert.match(yml, /NuGet\/login@[0-9a-f]{40} # v1/, 'NuGet/login is pinned to a full commit SHA');
  // workflow_dispatch is always a dry run, also when started from a tag (ref_type is then "tag" too): the tag name and
  // every job that publishes or releases are gated on a tag push, not on the ref type alone.
  assert.match(yml, /TAG: \$\{\{ github\.event_name == 'push' && github\.ref_type == 'tag' && github\.ref_name \|\| '' \}\}/);
  for (const job of ['publish-npm', 'publish-nuget', 'github-release']) {
    const block = new RegExp(`^  ${job}:\\n(?:    .*\\n|\\n)*`, 'm').exec(yml)?.[0] ?? '';
    assert.match(block, /^    if: github\.event_name == 'push' && github\.ref_type == 'tag'$/m, job);
  }
  assert.doesNotMatch(yml, /if: github\.ref_type == 'tag'/, 'a tag ref alone must not publish');
  const uses = [...yml.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]).filter((u) => !u.startsWith('./'));
  for (const u of uses) assert.ok(u.startsWith('actions/') || u.startsWith('NuGet/login@'), `${u}: first-party actions only, apart from NuGet/login`);
});

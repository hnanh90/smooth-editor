// Pure functions of the release tooling: the lockstep version of every package, the CHANGELOG, and the file lists of
// what the release workflow packs. No dependencies; every function takes the repository root, so tests run them on a
// temporary copy. scripts/release.mjs is the CLI; packages/core/test/release.test.js tests these functions.
//
//   readVersions(repo)            every place that carries the version, with its value
//   check(repo, tag?, options)    problems (a list of strings, empty when fine): the versions differ, the CHANGELOG is
//                                 malformed, or (with a tag) the tag does not match the version
//   bump(repo, version, options)  writes the version into every place (the root lockfile is then normalised by npm)
//   notes(repo, version, options) the CHANGELOG section of a version (the GitHub release notes)
//   expectedPackFiles(repo)       the file list of each npm tarball (shared with the pack test)
//   verifyArtifacts(repo, dir)    problems found in the packed tarballs and the .nupkg
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

/** The published npm packages: folder → name. */
export const NPM_PACKAGES = { 'packages/core': '@hnanh90/smooth-editor', 'packages/react': '@hnanh90/smooth-editor-react' };
/** The tarball each package packs to (npm: the scope without @, a hyphen, the name, the version). */
const TARBALLS = {
  'packages/core': (version) => `hnanh90-smooth-editor-${version}.tgz`,
  'packages/react': (version) => `hnanh90-smooth-editor-react-${version}.tgz`,
};
/** The core owns the version; every other place must equal it. */
const CORE = 'packages/core';
const ANGULAR_SAMPLE = 'samples/web/angular';
const CSPROJ = 'src/SmoothEditor/SmoothEditor.csproj';
const CHANGELOG = 'CHANGELOG.md';
/** The README of the NuGet package (packed as README.md; the root README is the full documentation, not packed). */
const NUGET_README = 'src/SmoothEditor/README.md';
/** Documents with version strings in install and CDN examples (the ones that exist are scanned). */
const DOC_FILES = ['README.md', 'packages/core/README.md', 'packages/react/README.md', 'src/SmoothEditor/README.md'];
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const VERSION = /^\d+\.\d+\.\d+$/;
/** `dotnet add package SmoothEditor --version X.Y.Z` and `@hnanh90/smooth-editor[-react]@X.Y.Z` (CDN URLs, installs). */
const DOC_VERSION = /(?<pre>dotnet add package SmoothEditor --version |@hnanh90\/smooth-editor(?:-react)?@)(?<v>\d+\.\d+\.\d+)/g;
const CSPROJ_VERSION = /(?<pre><Version>)(?<v>[^<]*)/g;

const file = (repo, rel) => path.join(repo, ...rel.split('/'));
const readText = (repo, rel) => fs.readFileSync(file(repo, rel), 'utf8');
const exists = (repo, rel) => fs.existsSync(file(repo, rel));
const readJson = (repo, rel) => JSON.parse(readText(repo, rel));
const writeJson = (repo, rel, data) => fs.writeFileSync(file(repo, rel), `${JSON.stringify(data, null, 2)}\n`);

/** The workspace folders of the root package.json (`packages/*` expanded over the folders that have a package.json). */
function workspaceDirs(repo) {
  return readJson(repo, 'package.json').workspaces.flatMap((entry) => {
    if (!entry.endsWith('/*')) return [entry];
    const base = entry.slice(0, -2);
    return fs
      .readdirSync(file(repo, base), { withFileTypes: true })
      .filter((d) => d.isDirectory() && exists(repo, `${base}/${d.name}/package.json`))
      .map((d) => `${base}/${d.name}`);
  });
}

/**
 * Every place that carries the version, as `{ file, where, version, set(next) }` (`set` changes the in-memory copy;
 * `flush()` writes what changed). One list drives readVersions, check and bump, so they cannot disagree.
 */
function scan(repo) {
  const internal = new Set(Object.values(NPM_PACKAGES));
  const entries = [];
  const dirty = new Set();
  const jsons = new Map();
  const json = (rel) => {
    if (!jsons.has(rel)) jsons.set(rel, readJson(repo, rel));
    return jsons.get(rel);
  };
  const jsonEntry = (rel, where, holder, key) =>
    entries.push({
      file: rel,
      where,
      version: holder[key],
      set(next) {
        holder[key] = next;
        dirty.add(rel);
      },
    });
  /** The version field and every dependency on one of our packages, of a package.json-shaped object. */
  const packageEntries = (rel, pkg, where = '') => {
    jsonEntry(rel, `${where}version`, pkg, 'version');
    for (const field of DEP_FIELDS) {
      for (const name of Object.keys(pkg[field] ?? {})) {
        if (internal.has(name)) jsonEntry(rel, `${where}${field}.${name}`, pkg[field], name);
      }
    }
  };

  const dirs = [...workspaceDirs(repo), ANGULAR_SAMPLE];
  for (const dir of dirs) packageEntries(`${dir}/package.json`, json(`${dir}/package.json`));

  // The root lockfile lists each workspace; the Angular sample's own lockfile names itself twice.
  const lock = json('package-lock.json');
  for (const dir of workspaceDirs(repo)) {
    if (lock.packages?.[dir]) packageEntries('package-lock.json', lock.packages[dir], `packages["${dir}"].`);
  }
  const ngLock = json(`${ANGULAR_SAMPLE}/package-lock.json`);
  jsonEntry(`${ANGULAR_SAMPLE}/package-lock.json`, 'version', ngLock, 'version');
  jsonEntry(`${ANGULAR_SAMPLE}/package-lock.json`, 'packages[""].version', ngLock.packages[''], 'version');

  // Text files: the <Version> of the NuGet package and the version strings of the documents.
  const texts = new Map();
  const text = (rel) => {
    if (!texts.has(rel)) texts.set(rel, readText(repo, rel));
    return texts.get(rel);
  };
  /** Every match of `re` (named groups `pre` and `v`) is a place; setting one replaces the version of all matches. */
  const textEntries = (rel, re) => {
    const body = text(rel);
    for (const m of body.matchAll(re)) {
      const line = body.slice(0, m.index).split('\n').length;
      entries.push({
        file: rel,
        where: `line ${line}`,
        version: m.groups.v,
        set(next) {
          texts.set(rel, texts.get(rel).replace(re, (...args) => args.at(-1).pre + next));
          dirty.add(rel);
        },
      });
    }
  };
  textEntries(CSPROJ, CSPROJ_VERSION);
  for (const rel of DOC_FILES) if (exists(repo, rel)) textEntries(rel, DOC_VERSION);

  return {
    entries,
    flush() {
      for (const rel of dirty) {
        if (jsons.has(rel)) writeJson(repo, rel, jsons.get(rel));
        else fs.writeFileSync(file(repo, rel), texts.get(rel));
      }
    },
  };
}

/** Every place that carries the version: `[{ file, where, version }]`. */
export function readVersions(repo) {
  return scan(repo).entries.map(({ file: f, where, version }) => ({ file: f, where, version }));
}

// --- CHANGELOG ------------------------------------------------------------------------------------

/**
 * The sections of a Keep a Changelog file, newest first: `[{ name, date, line, body }]`. `name` is `Unreleased` or a
 * version; `date` is the `YYYY-MM-DD` of `## [x.y.z] - date`, or null. `body` is trimmed and stops before the next
 * section; the link references at the bottom are not part of it.
 */
export function parseChangelog(text) {
  const lines = text.split(/\r?\n/);
  const sections = [];
  lines.forEach((row, i) => {
    const m = /^## \[([^\]]+)\](?: - (\d{4}-\d{2}-\d{2}))?\s*$/.exec(row);
    if (m) sections.push({ name: m[1], date: m[2] ?? null, line: i + 1, start: i + 1, body: '' });
    else if (/^## /.test(row)) sections.push({ name: row.slice(3).trim(), date: null, line: i + 1, start: i + 1, body: '', malformed: true });
  });
  sections.forEach((s, k) => {
    const end = k + 1 < sections.length ? sections[k + 1].line - 1 : lines.length;
    const body = lines.slice(s.start, end);
    // Link references (`[0.1.0]: https://…`) close the last section and are not part of it.
    while (body.length && (body.at(-1).trim() === '' || /^\[[^\]]+\]:\s*\S/.test(body.at(-1)))) body.pop();
    s.body = body.join('\n').trim();
    delete s.start;
  });
  return sections;
}

const isRealDate = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

/**
 * The CHANGELOG section of `version`: the dated one, or with `unreleasedOk` (a dry run before the release is dated)
 * the `Unreleased` one. Throws when there is none or it is empty.
 */
export function notes(repo, version, { unreleasedOk = false } = {}) {
  if (!exists(repo, CHANGELOG)) throw new Error(`${CHANGELOG} does not exist`);
  const sections = parseChangelog(readText(repo, CHANGELOG));
  let section = sections.find((s) => s.name === version && s.date);
  if (!section && unreleasedOk) section = sections.find((s) => s.name === 'Unreleased');
  if (!section) throw new Error(`${CHANGELOG} has no dated section "## [${version}] - YYYY-MM-DD"`);
  if (!section.body) throw new Error(`the ${CHANGELOG} section [${section.name}] is empty`);
  return section.body;
}

// --- check -----------------------------------------------------------------------------------------

/** Runs git in a folder: `{ status, stdout }`. The default for check's `git` option. */
export function runGit(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { status: r.status ?? 1, stdout: r.stdout ?? '' };
}

/**
 * Problems of the repository, as a list of strings (empty when it is fine):
 * - every place of readVersions equals the core's version, and that is X.Y.Z;
 * - the CHANGELOG exists and starts with an undated `## [Unreleased]`.
 * With `tag` (`v` + version):
 * - the tag is `vX.Y.Z` and equals `v` + the version;
 * - the CHANGELOG has a section `## [X.Y.Z] - YYYY-MM-DD` with a real date and some text;
 * - when the tag exists in the repository (or `requireTagRef` is set, as the release workflow does), its commit is an
 *   ancestor of `origin/main`. Before the tag exists (a pull request, a dry run) this check is skipped.
 * `git(args)` runs git in the repository (injected by the tests).
 */
export function check(repo, tag = '', { requireTagRef = false, git = (args) => runGit(args, repo) } = {}) {
  const problems = [];
  const core = readJson(repo, `${CORE}/package.json`).version;
  if (!VERSION.test(String(core))) problems.push(`${CORE}/package.json: version "${core}" is not X.Y.Z`);
  for (const e of readVersions(repo)) {
    if (e.version !== core) problems.push(`${e.file}: ${e.where} is "${e.version}", expected "${core}"`);
  }

  let sections = [];
  if (!exists(repo, CHANGELOG)) problems.push(`${CHANGELOG} does not exist`);
  else {
    sections = parseChangelog(readText(repo, CHANGELOG));
    const first = sections[0];
    if (!first || first.name !== 'Unreleased' || first.date) {
      problems.push(`${CHANGELOG}: the first section must be "## [Unreleased]" (undated)`);
    }
    for (const s of sections) {
      if (s.malformed) problems.push(`${CHANGELOG}:${s.line}: "## ${s.name}" is not "## [X.Y.Z] - YYYY-MM-DD" or "## [Unreleased]"`);
    }
  }

  if (tag) {
    if (!/^v\d+\.\d+\.\d+$/.test(tag)) problems.push(`the tag "${tag}" is not vX.Y.Z`);
    else if (tag !== `v${core}`) problems.push(`the tag is "${tag}", but the version is ${core} (expected "v${core}")`);

    const section = sections.find((s) => s.name === core && !s.malformed);
    if (!section) problems.push(`${CHANGELOG}: no section "## [${core}] - YYYY-MM-DD"`);
    else if (!section.date) problems.push(`${CHANGELOG}:${section.line}: the [${core}] section has no date ("## [${core}] - YYYY-MM-DD")`);
    else if (!isRealDate(section.date)) problems.push(`${CHANGELOG}:${section.line}: "${section.date}" is not a real date`);
    else if (!section.body) problems.push(`${CHANGELOG}:${section.line}: the [${core}] section is empty`);

    if (/^v\d+\.\d+\.\d+$/.test(tag)) problems.push(...checkAncestry(tag, requireTagRef, git));
  }
  return problems;
}

/** The tagged commit must be on origin/main. Skipped when the tag does not exist yet (unless `required`). */
function checkAncestry(tag, required, git) {
  const commit = git(['rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`]);
  if (commit.status !== 0) return required ? [`the tag ${tag} does not exist in this checkout`] : [];
  const sha = commit.stdout.trim();
  const main = git(['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main']);
  if (main.status !== 0) return ['origin/main not found: fetch the whole history (actions/checkout with fetch-depth: 0)'];
  const ancestor = git(['merge-base', '--is-ancestor', sha, 'refs/remotes/origin/main']);
  if (ancestor.status === 0) return [];
  if (ancestor.status === 1) return [`the commit of ${tag} (${sha.slice(0, 12)}) is not on origin/main`];
  return [`git merge-base failed for ${tag} (exit ${ancestor.status})`];
}

// --- bump ------------------------------------------------------------------------------------------

/**
 * Writes `version` into every place of readVersions (JSON with the 2-space format npm uses, `<Version>` and the
 * version strings of the documents) and returns the files it changed. Then it runs `npm install --package-lock-only
 * --ignore-scripts` so that npm confirms the root lockfile (skipped with `install: false`, as the tests do).
 * The CHANGELOG is not touched: move `Unreleased` to a dated section by hand.
 */
export function bump(repo, version, { install = true } = {}) {
  if (!VERSION.test(String(version))) throw new Error(`"${version}" is not a version X.Y.Z`);
  const scanned = scan(repo);
  const changed = new Set();
  for (const e of scanned.entries) {
    if (e.version !== version) {
      e.set(version);
      changed.add(e.file);
    }
  }
  scanned.flush();
  if (install) {
    const before = fs.readFileSync(file(repo, 'package-lock.json'), 'utf8');
    // One command string, no untrusted input: it also runs through the shell on Windows, where npm is a .cmd file.
    const r = spawnSync('npm install --package-lock-only --ignore-scripts --no-audit --no-fund', {
      cwd: repo,
      encoding: 'utf8',
      shell: true,
    });
    if (r.status !== 0) throw new Error(`npm install --package-lock-only failed:\n${r.stderr}`);
    if (fs.readFileSync(file(repo, 'package-lock.json'), 'utf8') !== before) changed.add('package-lock.json');
  }
  return [...changed].sort();
}

// --- packed files ---------------------------------------------------------------------------------

/** Every file under a folder, as `/`-separated paths relative to it. */
function walk(dir, prefix = '') {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name), `${prefix}${d.name}/`) : [`${prefix}${d.name}`]));
}

/**
 * What each npm tarball must contain (sorted, relative to the package root), by package name, plus its file name:
 * the core ships dist/ (the licence files are in it), its README.md and package.json; the React wrapper ships
 * index.js, index.d.ts, its README.md, package.json, and the repository's LICENSE and NOTICE (copied in by its prepack
 * script). The pack test and the release workflow check against this one list. The core's dist/ must be built.
 */
export function expectedPackFiles(repo) {
  const result = {};
  for (const [dir, name] of Object.entries(NPM_PACKAGES)) {
    const { version } = readJson(repo, `${dir}/package.json`);
    const files =
      dir === CORE
        ? [...walk(file(repo, `${dir}/dist`)).map((f) => `dist/${f}`), 'README.md', 'package.json']
        : ['LICENSE', 'NOTICE', 'README.md', 'index.d.ts', 'index.js', 'package.json'];
    result[name] = { dir, version, tarball: TARBALLS[dir](version), files: files.sort() };
  }
  return result;
}

/** The text up to the first NUL. */
const cString = (buf) => {
  const end = buf.indexOf(0);
  return buf.toString('utf8', 0, end < 0 ? buf.length : end);
};

/** The `key=value` records of a pax extended header. */
function paxRecords(data) {
  const out = {};
  let pos = 0;
  while (pos < data.length) {
    const space = data.indexOf(0x20, pos);
    if (space < 0) break;
    const length = Number.parseInt(data.toString('utf8', pos, space), 10);
    if (!(length > 0)) break;
    const record = data.toString('utf8', space + 1, pos + length - 1);
    const eq = record.indexOf('=');
    if (eq > 0) out[record.slice(0, eq)] = record.slice(eq + 1);
    pos += length;
  }
  return out;
}

/** The regular files of a gzipped tar: Map of path (without npm's leading `package/`) → bytes. */
export function readTarball(bytes) {
  const tar = zlib.gunzipSync(bytes);
  const files = new Map();
  let pos = 0;
  let nextPath = null;
  while (pos + 512 <= tar.length) {
    const header = tar.subarray(pos, pos + 512);
    if (header.every((b) => b === 0)) break;
    let name = cString(header.subarray(0, 100));
    if (cString(header.subarray(257, 262)) === 'ustar') {
      const prefix = cString(header.subarray(345, 500));
      if (prefix) name = `${prefix}/${name}`;
    }
    const size = Number.parseInt(cString(header.subarray(124, 136)).trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 0x30);
    const data = tar.subarray(pos + 512, pos + 512 + size);
    pos += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') nextPath = paxRecords(data).path ?? null;
    else if (type === 'L') nextPath = cString(data);
    else if (type === 'g') continue;
    else {
      if (nextPath) name = nextPath;
      nextPath = null;
      if (type === '0') {
        if (!name.startsWith('package/')) throw new Error(`tarball entry "${name}" is outside package/`);
        files.set(name.slice('package/'.length), Buffer.from(data));
      }
    }
  }
  return files;
}

/** The entries of a zip (a .nupkg) as a Map of name → () => bytes. Stored and deflated entries, no zip64. */
export function readZip(bytes) {
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a zip file (no end-of-central-directory record)');
  const count = bytes.readUInt16LE(eocd + 10);
  let pos = bytes.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    if (bytes.readUInt32LE(pos) !== 0x02014b50) throw new Error('corrupt zip central directory');
    const method = bytes.readUInt16LE(pos + 10);
    const compressed = bytes.readUInt32LE(pos + 20);
    const nameLength = bytes.readUInt16LE(pos + 28);
    const extraLength = bytes.readUInt16LE(pos + 30);
    const commentLength = bytes.readUInt16LE(pos + 32);
    const local = bytes.readUInt32LE(pos + 42);
    // NuGet writes percent-encoded names for some characters; compare decoded.
    const raw = bytes.toString('utf8', pos + 46, pos + 46 + nameLength);
    let name = raw;
    try {
      name = decodeURIComponent(raw);
    } catch {
      // keep the raw name
    }
    entries.set(name, () => {
      const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
      const data = bytes.subarray(start, start + compressed);
      return method === 0 ? Buffer.from(data) : zlib.inflateRawSync(data);
    });
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** A git URL as https://github.com/<owner>/<repo>: no `git+` prefix, no `.git` suffix. */
export const normalizeRepoUrl = (url) => url.replace(/^git\+/, '').replace(/\.git$/, '');

/**
 * Problems found in `dir`, where the release workflow packed the npm tarballs and the .nupkg:
 * - each npm tarball exists under its name (hnanh90-smooth-editor-<v>.tgz, hnanh90-smooth-editor-react-<v>.tgz), holds
 *   exactly the files of expectedPackFiles, and its package.json has the right name and version; the licence files in
 *   the tarballs equal the repository's (the React tarball's come from prepack, which npm may not have run), and
 *   each tarball's README.md is its package's README;
 * - SmoothEditor.<v>.nupkg exists, carries the README (the NuGet one, src/SmoothEditor/README.md, not the root
 *   README), LICENSE, NOTICE, THIRD-PARTY-NOTICES.md and the library, and its .nuspec has the version, the repository
 *   URL (the npm packages' one) and, with `commit`, that commit.
 */
export function verifyArtifacts(repo, dir, { commit } = {}) {
  const problems = [];
  const core = readJson(repo, `${CORE}/package.json`);
  for (const [name, expected] of Object.entries(expectedPackFiles(repo))) {
    const tarball = path.join(dir, expected.tarball);
    if (!fs.existsSync(tarball)) {
      problems.push(`${expected.tarball}: not found in ${dir}`);
      continue;
    }
    let files;
    try {
      files = readTarball(fs.readFileSync(tarball));
    } catch (e) {
      problems.push(`${expected.tarball}: ${e.message}`);
      continue;
    }
    const actual = [...files.keys()].sort();
    for (const f of expected.files) if (!files.has(f)) problems.push(`${expected.tarball}: missing ${f}`);
    for (const f of actual) if (!expected.files.includes(f)) problems.push(`${expected.tarball}: unexpected ${f}`);
    const pkg = files.has('package.json') ? JSON.parse(files.get('package.json').toString('utf8')) : {};
    if (pkg.name !== name) problems.push(`${expected.tarball}: package.json name is "${pkg.name}", expected "${name}"`);
    if (pkg.version !== core.version) problems.push(`${expected.tarball}: package.json version is "${pkg.version}", expected "${core.version}"`);
    const licenceFolder = expected.dir === CORE ? 'dist/' : '';
    for (const licence of ['LICENSE', 'NOTICE']) {
      const packed = files.get(`${licenceFolder}${licence}`);
      if (packed && !packed.equals(fs.readFileSync(file(repo, licence)))) {
        problems.push(`${expected.tarball}: ${licenceFolder}${licence} differs from the repository's ${licence}`);
      }
    }
    const packedReadme = files.get('README.md');
    if (packedReadme && !packedReadme.equals(fs.readFileSync(file(repo, `${expected.dir}/README.md`)))) {
      problems.push(`${expected.tarball}: README.md differs from ${expected.dir}/README.md`);
    }
  }

  const nupkg = path.join(dir, `SmoothEditor.${core.version}.nupkg`);
  if (!fs.existsSync(nupkg)) problems.push(`SmoothEditor.${core.version}.nupkg: not found in ${dir}`);
  else {
    try {
      problems.push(...verifyNupkg(repo, fs.readFileSync(nupkg), core, commit));
    } catch (e) {
      problems.push(`SmoothEditor.${core.version}.nupkg: ${e.message}`);
    }
  }
  return problems;
}

/** What the .nupkg must carry: the documents, the library, and the static web assets (the editor's JS and CSS). */
const NUPKG_FILES = [
  'README.md',
  'LICENSE',
  'NOTICE',
  'THIRD-PARTY-NOTICES.md',
  'SmoothEditor.nuspec',
  'lib/net10.0/SmoothEditor.dll',
  'staticwebassets/smooth-editor.js',
  'staticwebassets/smooth-editor.css',
  'staticwebassets/smooth-content.js',
  'staticwebassets/smooth-content.css',
];

function verifyNupkg(repo, bytes, core, commit) {
  const problems = [];
  const label = `SmoothEditor.${core.version}.nupkg`;
  const entries = readZip(bytes);
  for (const f of NUPKG_FILES) if (!entries.has(f)) problems.push(`${label}: missing ${f}`);
  if (entries.has('README.md') && !entries.get('README.md')().equals(fs.readFileSync(file(repo, NUGET_README)))) {
    problems.push(`${label}: README.md differs from ${NUGET_README}`);
  }
  if (!entries.has('SmoothEditor.nuspec')) return problems;
  const nuspec = entries.get('SmoothEditor.nuspec')().toString('utf8');
  const tag = (name) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(nuspec)?.[1];
  const url = normalizeRepoUrl(core.repository.url);
  if (tag('id') !== 'SmoothEditor') problems.push(`${label}: nuspec id is "${tag('id')}"`);
  if (tag('version') !== core.version) problems.push(`${label}: nuspec version is "${tag('version')}", expected "${core.version}"`);
  if (tag('projectUrl') !== url) problems.push(`${label}: nuspec projectUrl is "${tag('projectUrl')}", expected "${url}"`);
  const repository = /<repository\b([^>]*)\/?>/.exec(nuspec)?.[1] ?? '';
  const attr = (name) => new RegExp(`\\b${name}="([^"]*)"`).exec(repository)?.[1];
  if (attr('url') !== `${url}.git`) problems.push(`${label}: nuspec repository url is "${attr('url')}", expected "${url}.git"`);
  if (!/^[0-9a-f]{40}$/.test(attr('commit') ?? '')) problems.push(`${label}: nuspec repository has no commit (SourceLink)`);
  else if (commit && attr('commit') !== commit) problems.push(`${label}: nuspec commit is ${attr('commit')}, expected ${commit}`);
  return problems;
}

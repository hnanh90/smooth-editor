// The documentation does not drift from the code. README.md is the full documentation (GitHub); the three package
// READMEs (packages/core, packages/react, src/SmoothEditor, the ones npm and nuget.org show) stay short and link to it
// with absolute URLs, because npm and nuget.org do not resolve relative links. What is checked:
//   - every anchor link, in the four READMEs and in the `homepage` of the npm packages, names a heading that exists
//     (GitHub's slug rule), and no heading slug is ambiguous;
//   - the package READMEs have no relative links, images or HTML src/href;
//   - every `@hnanh90/smooth-editor…` import or URL path is an `exports` key or a file of the built package;
//   - install commands name the right packages, CDN versions equal the core version;
//   - the NuGet package packs its own README, and NOTICE names the bundled builds;
//   - once the CHANGELOG section of the core version is dated, no document says the packages are not published yet.
// The repository's links are read from the packages' own metadata, so a renamed repository changes one place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';
import { parseChangelog } from '../../../scripts/lib/release.mjs';

const root = fileURLToPath(repo);
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const core = json('packages/core/package.json');
const react = json('packages/react/package.json');
const rootPackage = json('package.json');
const distDir = path.join(root, 'packages/core/dist');
const hasDist = existsSync(distDir);

/** The full documentation and the three short READMEs. */
const ROOT = 'README.md';
const PACKAGE_READMES = ['packages/core/README.md', 'packages/react/README.md', 'src/SmoothEditor/README.md'];
const READMES = [ROOT, ...PACKAGE_READMES];

/** https://github.com/<owner>/<repo>, from the core's repository field. */
const REPO_URL = core.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');

// --- Markdown helpers ------------------------------------------------------------------------------

/** The text with fenced code blocks removed (headings and links inside code are not headings and links). */
function outsideFences(text) {
  const out = [];
  let fence = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(`{3,}|~{3,})/.exec(line);
    if (m) {
      if (!fence) fence = m[1][0];
      else if (m[1][0] === fence) fence = null;
      continue;
    }
    if (!fence) out.push(line);
  }
  return out.join('\n');
}

/** The contents of the fenced code blocks, as one text. */
function insideFences(text) {
  const out = [];
  let fence = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(`{3,}|~{3,})/.exec(line);
    if (m) {
      if (!fence) fence = m[1][0];
      else if (m[1][0] === fence) fence = null;
      continue;
    }
    if (fence) out.push(line);
  }
  return out.join('\n');
}

/** GitHub's heading anchors, in order: lower case, punctuation removed, spaces to hyphens, `-1`, `-2` for repeats. */
function anchors(text) {
  const seen = new Map();
  const list = [];
  for (const m of outsideFences(text).matchAll(/^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)) {
    const base = m[1]
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '')
      .replace(/ /g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    list.push({ heading: m[1], base, slug: n ? `${base}-${n}` : base });
  }
  return list;
}
const slugs = (rel) => new Set(anchors(read(rel)).map((a) => a.slug));

/** Inline links and images of the prose: [{ url, image }]. Code spans and fenced blocks are skipped. */
function links(text) {
  const prose = outsideFences(text).replace(/`[^`\n]*`/g, '');
  return [...prose.matchAll(/(!?)\[(?:[^\]\\]|\\.)*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => ({ url: m[2], image: m[1] === '!' }));
}

/** `src` and `href` attributes of raw HTML in the prose. */
function htmlUrls(text) {
  const prose = outsideFences(text).replace(/`[^`\n]*`/g, '');
  return [...prose.matchAll(/<[a-z][^>]*\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
}

const isAbsolute = (url) => /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//');

/**
 * Resolves a link of `from` to what it must find: `{ file, anchor }` for a link into this repository (a relative path,
 * a same-page anchor, or a github.com URL of this repository), null for every other URL.
 */
function resolveRepoLink(from, url) {
  const [target, anchor] = url.split('#');
  if (!isAbsolute(url)) {
    if (url.startsWith('#')) return { file: from, anchor };
    return { file: path.posix.normalize(path.posix.join(path.posix.dirname(from), decodeURI(target))), anchor, relative: true };
  }
  if (url === REPO_URL || target === REPO_URL || target === `${REPO_URL}/`) return { file: ROOT, anchor };
  if (target.startsWith(`${REPO_URL}/blob/main/`)) return { file: decodeURI(target.slice(`${REPO_URL}/blob/main/`.length)), anchor };
  return null;
}

// --- Anchors ---------------------------------------------------------------------------------------

test('the slug rule matches GitHub on the README headings that carry punctuation', () => {
  const list = anchors('# A\n\n## Sanitizing (.NET / Node)\n\n## Set up\n\n```\n## not a heading\n```\n\n## Set up\n\n## `Code` and [link](x)');
  assert.deepEqual(list.map((a) => a.slug), ['a', 'sanitizing-net--node', 'set-up', 'set-up-1', 'code-and-link']);
});

test('no two headings of the README have the same anchor', () => {
  const list = anchors(read(ROOT));
  const seen = new Set();
  for (const a of list) {
    assert.ok(!seen.has(a.base), `"${a.heading}" repeats the anchor #${a.base}`);
    seen.add(a.base);
  }
});

test('the README has a section for every platform and for the topics the package READMEs link to', () => {
  const have = slugs(ROOT);
  for (const slug of [
    'packages', 'blazor', 'set-up', 'write', 'display', 'limitations', 'output-modes', 'theming', 'javascript', 'web-component',
    'typescript', 'react', 'vue', 'angular', 'sanitizing-net--node', 'browser-support', 'versioning-and-releases', 'develop',
    'contributing', 'license',
  ]) {
    assert.ok(have.has(slug), `README.md has no heading for #${slug}`);
  }
});

test('every anchor link of the READMEs names an existing heading, and every relative link an existing file', () => {
  let checked = 0;
  for (const rel of READMES) {
    for (const { url } of links(read(rel))) {
      const link = resolveRepoLink(rel, url);
      if (!link) continue;
      assert.ok(existsSync(path.join(root, link.file)), `${rel}: ${url} points to ${link.file}, which does not exist`);
      // #readme is GitHub's own anchor for the rendered README, not a heading.
      if (link.anchor && !(link.file === ROOT && link.anchor === 'readme') && link.file.endsWith('.md')) {
        assert.ok(slugs(link.file).has(link.anchor), `${rel}: ${url} points to #${link.anchor}, which is not a heading of ${link.file}`);
      }
      checked++;
    }
  }
  assert.ok(checked > 0, 'no repository link was checked');
});

test('the homepage of each npm package is the README section for it', () => {
  for (const [pkg, anchor] of [[core, 'javascript'], [react, 'react']]) {
    assert.equal(pkg.homepage, `${REPO_URL}#${anchor}`, pkg.name);
    assert.ok(slugs(ROOT).has(anchor), `${pkg.name}: README.md has no heading for #${anchor}`);
  }
});

// --- The short READMEs -----------------------------------------------------------------------------

test('the package READMEs have no relative links, images or HTML src and href (npm and nuget.org do not resolve them)', () => {
  for (const rel of PACKAGE_READMES) {
    const text = read(rel);
    for (const { url, image } of links(text)) {
      assert.ok(isAbsolute(url), `${rel}: the ${image ? 'image' : 'link'} ${url} is relative`);
    }
    for (const url of htmlUrls(text)) assert.ok(isAbsolute(url), `${rel}: the HTML URL ${url} is relative`);
    // Every link to this repository is a full https URL (so is every anchor link: "#set-up" alone would not resolve).
    assert.ok(!/\]\(#/.test(outsideFences(text)), `${rel}: a link to a same-page anchor`);
  }
});

test('the package READMEs stay short and link to the full documentation', () => {
  for (const rel of PACKAGE_READMES) {
    const text = read(rel);
    assert.ok(text.split('\n').length <= 100, `${rel} is ${text.split('\n').length} lines: the details belong in README.md`);
    assert.ok(text.includes(`${REPO_URL}#readme`), `${rel} does not link to ${REPO_URL}#readme`);
    assert.ok(text.includes(`${REPO_URL}/blob/main/CHANGELOG.md`), `${rel} does not link to the CHANGELOG`);
    assert.ok(text.includes(`${REPO_URL}/blob/main/LICENSE`), `${rel} does not link to the LICENSE`);
    assert.match(text, /^# \S/m, `${rel} has no title`);
  }
});

// --- Packages, imports and URLs --------------------------------------------------------------------

/** What `@hnanh90/smooth-editor/<sub>` and `/<sub>` of the React package resolve to, as a file of the built core. */
function resolveExport(pkg, sub) {
  const key = sub ? `./${sub}` : '.';
  if (pkg.exports[key]) return { key, target: pkg.exports[key] };
  for (const [pattern, target] of Object.entries(pkg.exports)) {
    const star = pattern.indexOf('*');
    if (star < 0) continue;
    const head = pattern.slice(0, star);
    const tail = pattern.slice(star + 1);
    if (key.startsWith(head) && key.endsWith(tail) && key.length >= pattern.length - 1) {
      const part = key.slice(head.length, key.length - tail.length);
      if (part && !part.includes('/')) {
        const file = defaultTarget(target).replaceAll('*', part);
        return { key: pattern, target: file, pattern: true };
      }
    }
  }
  return null;
}
const defaultTarget = (target) => (typeof target === 'string' ? target : target.default);

test('every @hnanh90/smooth-editor import or entry named in a README is an exports key of the package', () => {
  let checked = 0;
  for (const rel of READMES) {
    // The CDN form `@hnanh90/smooth-editor@0.1.0/dist/...` is checked below; here only `@scope/name/<subpath>`.
    const text = read(rel);
    for (const m of text.matchAll(/@hnanh90\/(smooth-editor(?:-react)?)(?![\w-])(?!@)((?:\/[\w.*-]+)*)/g)) {
      const pkg = m[1] === 'smooth-editor' ? core : react;
      const sub = m[2].replace(/^\//, '').replace(/\.+$/, '');
      const found = resolveExport(pkg, sub);
      assert.ok(found, `${rel}: ${m[0]} is not an export of ${pkg.name} (${Object.keys(pkg.exports).join(', ')})`);
      if (hasDist && pkg === core) {
        const file = path.join(root, 'packages/core', defaultTarget(found.target));
        assert.ok(existsSync(file), `${rel}: ${m[0]} resolves to ${defaultTarget(found.target)}, which is not built`);
      }
      checked++;
    }
  }
  assert.ok(checked > 0, 'no entry was checked');
});

test('the entries table of the core README lists the exports of the package', () => {
  const table = read('packages/core/README.md');
  const named = new Set([...table.matchAll(/`@hnanh90\/smooth-editor((?:\/[\w./*-]+)?)`/g)].map((m) => m[1].replace(/^\//, '')));
  // `/locales/en`, `/locales/vi` and the two stylesheets are written out; every other export has its own row.
  for (const key of Object.keys(core.exports)) {
    const sub = key === '.' ? '' : key.slice(2);
    if (sub.includes('*')) {
      const folder = sub.split('/')[0];
      assert.ok([...named].some((n) => n.startsWith(`${folder}/`)) || table.includes(`/${folder}/`), `the entries table does not cover ${key}`);
    } else {
      assert.ok(named.has(sub), `the entries table does not list ${key}`);
    }
  }
});

test('the main-entry row of the core README lists every runtime export of src/index.js', () => {
  const names = [...read('packages/core/src/index.js').matchAll(/^export\s*\{([^}]+)\}/gm)].flatMap((m) => m[1].split(',').map((n) => n.trim()).filter(Boolean));
  assert.ok(names.length > 0, 'no export found in src/index.js');
  const row = read('packages/core/README.md').split(/\r?\n/).find((l) => l.startsWith(`| \`${core.name}\` |`));
  assert.ok(row, 'the entries table has no row for the main entry');
  for (const name of names) assert.ok(row.includes(`\`${name}`), `the main-entry row does not list ${name}`);
});

test('CDN URLs name the core version and a file of the built package', () => {
  let checked = 0;
  for (const rel of READMES) {
    for (const m of read(rel).matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/(@hnanh90\/smooth-editor(?:-react)?)@([^/\s"'`)]+)\/([^\s"'`)]+)/g)) {
      assert.equal(m[1], core.name, `${rel}: ${m[0]} is not a URL of the core package`);
      assert.equal(m[2], core.version, `${rel}: ${m[0]} names version ${m[2]}, the package is ${core.version}`);
      assert.match(m[3], /^dist\//, `${rel}: ${m[0]} is not a file of dist/`);
      if (hasDist) assert.ok(existsSync(path.join(root, 'packages/core', m[3])), `${rel}: ${m[0]} is not a file of the built package`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'no CDN URL was checked');
  // Every version string of an install command or CDN URL is the package version.
  for (const rel of READMES) {
    for (const m of read(rel).matchAll(/@hnanh90\/smooth-editor(?:-react)?@(\d+\.\d+\.\d+)/g)) assert.equal(m[1], core.version, rel);
  }
});

test('install commands name the right packages', () => {
  const npmPackages = new Set([core.name, react.name]);
  for (const rel of READMES) {
    for (const line of insideFences(read(rel)).split('\n')) {
      const npm = /^\s*npm\s+(?:i|install|add)\s+(.*)$/.exec(line);
      if (npm) {
        for (const token of npm[1].split(/\s+/).filter((t) => t && !t.startsWith('-') && !t.startsWith('#'))) {
          assert.ok(npmPackages.has(token.replace(/(?<=.)@[^@/]+$/, '')), `${rel}: "${line.trim()}" installs ${token}`);
        }
      }
      const nuget = /^\s*dotnet\s+add\s+package\s+(\S+)/.exec(line);
      if (nuget) assert.equal(nuget[1], 'SmoothEditor', `${rel}: "${line.trim()}"`);
    }
  }
  const has = (rel, line) => assert.ok(insideFences(read(rel)).split('\n').some((l) => l.trim() === line), `${rel} has no "${line}"`);
  has(ROOT, `npm i ${core.name}`);
  has(ROOT, 'dotnet add package SmoothEditor');
  has('packages/core/README.md', `npm i ${core.name}`);
  has('packages/react/README.md', `npm i ${react.name} ${core.name}`);
  has('src/SmoothEditor/README.md', 'dotnet add package SmoothEditor');
  // The Packages table of the README shows the same three commands.
  const table = read(ROOT);
  for (const command of [`npm i ${core.name}`, `npm i ${react.name} ${core.name}`, 'dotnet add package SmoothEditor']) {
    assert.ok(table.includes(`\`${command}\``), `the Packages table of README.md does not show \`${command}\``);
  }
});

// --- NuGet and NOTICE ------------------------------------------------------------------------------

test('the NuGet package packs src/SmoothEditor/README.md as its README, and not the root README', () => {
  const csproj = read('src/SmoothEditor/SmoothEditor.csproj');
  const readme = /<PackageReadmeFile>([^<]+)<\/PackageReadmeFile>/.exec(csproj)?.[1];
  assert.equal(readme, 'README.md');
  const include = [...csproj.matchAll(/<None\s+Include="([^"]+)"\s+Pack="true"\s+PackagePath="([^"]*)"\s*\/>/g)]
    .map((m) => ({ include: m[1].replaceAll('\\', '/'), packagePath: m[2] }))
    .filter((i) => path.posix.basename(i.include) === readme);
  assert.equal(include.length, 1, 'one README entry in the project file');
  assert.equal(include[0].packagePath, '\\', 'packed at the package root');
  assert.equal(path.posix.normalize(path.posix.join('src/SmoothEditor', include[0].include)), 'src/SmoothEditor/README.md');
  assert.ok(existsSync(path.join(root, 'src/SmoothEditor/README.md')));
});

test('NOTICE names the bundled builds and where their third-party notices are', () => {
  const notice = read('NOTICE').replace(/\s+/g, ' ');
  assert.match(notice, /^SmoothEditor Copyright 2026 hnanh90 /);
  for (const part of ['the SmoothEditor NuGet package', 'dist/standalone/', core.name, 'Tiptap', 'ProseMirror', 'MIT License', 'THIRD-PARTY-NOTICES.md']) {
    assert.ok(notice.includes(part), `NOTICE does not mention "${part}"`);
  }
  const third = read('THIRD-PARTY-NOTICES.md');
  assert.ok(third.includes('NuGet package'), 'THIRD-PARTY-NOTICES.md does not mention the NuGet package');
  assert.ok(third.includes('dist/standalone/smooth-editor.js'), 'THIRD-PARTY-NOTICES.md does not mention the standalone build');
  assert.ok(third.includes(core.name), 'THIRD-PARTY-NOTICES.md does not mention the npm package');
});

// --- Commands --------------------------------------------------------------------------------------

test('README.md and CLAUDE.md document every root npm script', () => {
  const skipped = new Set(['test', 'watch']); // `npm test` has no `run`; `watch` is for core work only
  for (const name of Object.keys(rootPackage.scripts)) {
    if (skipped.has(name)) continue;
    // A boundary after the name, so `npm run build` is not satisfied by `npm run build:samples`.
    const command = new RegExp(`npm run ${name}(?![\\w:-])`);
    assert.ok(command.test(read(ROOT)), `README.md does not document npm run ${name}`);
    assert.ok(command.test(read('CLAUDE.md')), `CLAUDE.md does not document npm run ${name}`);
  }
  assert.equal(rootPackage.scripts['dev:angular'], 'npm --prefix samples/web/angular start');
});

// --- Not published yet -----------------------------------------------------------------------------

test('no document says the packages are not published once the CHANGELOG section of the core version is dated', () => {
  // npm freezes the README per version, so a "not published yet" note must be gone before the release is dated.
  const section = parseChangelog(read('CHANGELOG.md')).find((s) => s.name === core.version);
  if (!section?.date) return; // not released yet: the note is allowed
  const claim = /not published yet|not on (?:nuget|npm)(?: or (?:nuget|npm))? yet|(?:nuget|npm)(?: and| or) (?:nuget|npm) yet|not (?:yet )?(?:released|published|available)\b/i;
  for (const file of [...READMES, 'CONTRIBUTING.md', 'CLAUDE.md']) {
    const text = outsideFences(read(file));
    const found = text.split(/\r?\n/).find((line) => claim.test(line));
    assert.ok(!found, `${file} says the packages are not published, but ${core.version} is dated in CHANGELOG.md: ${found}`);
  }
});

// The plain HTML samples (samples/web/vanilla) point at files the build writes (skipped when dist/ is missing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { repo } from './paths.js';

const dist = new URL('packages/core/dist/', repo);
const skip = existsSync(fileURLToPath(dist)) ? false : 'dist/ is missing: run `npm run build` first';
const vanilla = new URL('samples/web/vanilla/', repo);
const pages = readdirSync(fileURLToPath(vanilla)).filter((name) => name.endsWith('.html'));

/** Every href, src and module import path of a page, resolved against the page's URL. */
function references(page) {
  const html = readFileSync(new URL(page, vanilla), 'utf8');
  const paths = [
    ...[...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]),
  ];
  return paths.map((p) => new URL(p, new URL(page, vanilla)));
}

test('the vanilla samples include index.html and element.html', () => {
  assert.ok(pages.includes('index.html') && pages.includes('element.html'), pages.join(', '));
});

test('every path a sample loads from packages/core/dist/ exists', { skip }, () => {
  for (const page of pages) {
    const built = references(page).filter((url) => url.href.startsWith(dist.href));
    assert.ok(built.length >= 3, `${page} loads the build`);
    for (const url of built) assert.ok(existsSync(fileURLToPath(url)), `${page}: ${url.href.slice(repo.href.length)}`);
  }
});

test('the pages link to each other', () => {
  for (const [page, other] of [['index.html', 'element.html'], ['element.html', 'index.html']]) {
    assert.ok(references(page).some((url) => url.href === new URL(other, vanilla).href), `${page} → ${other}`);
  }
});

test('element.html loads the standalone element entry and has named <smooth-editor>s inside a <form>', () => {
  const html = readFileSync(new URL('element.html', vanilla), 'utf8');
  assert.ok(references('element.html').some((url) => url.href === new URL('standalone/element.js', dist).href));
  const doc = new window.DOMParser().parseFromString(html, 'text/html');
  const editors = [...doc.querySelectorAll('form smooth-editor[name]')];
  assert.deepEqual(editors.map((el) => el.getAttribute('name')), ['body', 'summary']);
  assert.equal(doc.querySelectorAll('smooth-editor').length, editors.length, 'every editor is in the form');
  assert.match(editors[0].getAttribute('value'), /^<h2>/, 'the value attribute holds escaped HTML');
});

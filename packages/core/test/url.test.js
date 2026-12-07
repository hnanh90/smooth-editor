import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { safeUrl, safeLinkUrl } from '../src/util.js';

// The shared contract with SmoothContentPolicy.IsAllowedImageSrc / IsAllowedLinkHref (C#).
const vectors = JSON.parse(readFileSync(new URL('../spec/url-vectors.json', import.meta.url), 'utf8'));

for (const [list, fn] of [['image', safeUrl], ['link', safeLinkUrl]]) {
  test(`url-vectors.json ${list}: ${fn.name}`, () => {
    assert.ok(vectors[list].length > 50, `${list} vectors loaded`);
    for (const { input, expected, note } of vectors[list]) {
      assert.equal(fn(input) || null, expected, `${JSON.stringify(input)} (${note})`);
    }
  });
}

// Unpaired surrogates cannot travel in the JSON file (System.Text.Json rejects them), so they live here.
test('unpaired surrogates are rejected', () => {
  const hi = String.fromCharCode(0xd800);
  const lo = String.fromCharCode(0xdc00);
  for (const input of [`/img/${hi}.png`, `/img/${lo}.png`, `/${lo}${hi}`, `/a${hi}`, `https://example.com/${hi}`]) {
    assert.equal(safeUrl(input), '', JSON.stringify(input));
    assert.equal(safeLinkUrl(input), '', JSON.stringify(input));
  }
  // A proper pair is fine.
  assert.equal(safeUrl(`/img/${String.fromCodePoint(0x1f600)}.png`), `/img/${String.fromCodePoint(0x1f600)}.png`);
});

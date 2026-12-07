// Small helpers shared by the blocks.

// URL rule. Same rule as SmoothContentPolicy.IsAllowedImageSrc / IsAllowedLinkHref (C#); both must pass
// packages/core/spec/url-vectors.json. To change the rule, change the vectors first.
//  1. Trim invisible characters from both ends: U+0000-U+0020, U+007F-U+00A0, U+00AD, U+1680, U+180E,
//     U+2000-U+200F, U+2028-U+202F, U+205F-U+2064, U+3000, U+FEFF. Reject an empty result.
//  2. Reject any of those characters inside, any `\`, any unpaired surrogate, and more than 4096 characters.
//  3. Allow a site-relative path: `/` not followed by `/` or `\` (`/` alone is allowed).
//  4. Otherwise require `http://` or `https://` (any case), then an authority made of
//     - a host name: dot-separated non-empty labels of ASCII letters, digits, `-` and `_`. Hosts are ASCII only
//       (new URL() and .NET disagree on Unicode hosts), so write an internationalised host in its xn-- form.
//       If the last label is all digits or `0x...`, the host must be a dotted-decimal IPv4 address
//       (0-255, no leading zeros);
//     - or an IPv6 literal: `[`, hex digits, `:` and `.`, `]`;
//     - then an optional `:port` of 1-5 digits. So no `@` (user info) and no `%`.
//     The whole value must then parse as an absolute http(s) URL with a non-empty host
//     (`new URL()` here; `Uri.TryCreate` in C#).
//  5. Links only: also allow `mailto:` and `tel:` (any case) followed by at least one character.
// An allowed value is returned as the trimmed original string, never normalised, so HTML round-trips.

const MAX_LENGTH = 4096;
const SITE_PATH = /^\/(?![/\\])/;
const HTTP_AUTHORITY = /^https?:\/\/([^/?#]*)/i;
const IPV6_AUTHORITY = /^\[[0-9A-Fa-f:.]+\](?::[0-9]{1,5})?$/;
const NAME_AUTHORITY = /^([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)(?::[0-9]{1,5})?$/;
const NUMERIC_LAST_LABEL = /(?:^|\.)(?:[0-9]+|0[xX][0-9A-Fa-f]*)$/;
const IPV4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])$/;
const LINK_SCHEME = /^(?:mailto|tel):./i;

/** Controls, spaces and invisible format characters (step 1 of the URL rule). */
function isInvisible(c) {
  return (
    c <= 0x20 ||
    (c >= 0x7f && c <= 0xa0) ||
    c === 0xad ||
    c === 0x1680 ||
    c === 0x180e ||
    (c >= 0x2000 && c <= 0x200f) ||
    (c >= 0x2028 && c <= 0x202f) ||
    (c >= 0x205f && c <= 0x2064) ||
    c === 0x3000 ||
    c === 0xfeff
  );
}

/** Steps 1-2 of the URL rule: the trimmed value, or '' when it is empty or has a forbidden character. */
function cleanUrl(value) {
  const s = String(value ?? '');
  let start = 0;
  let end = s.length;
  while (start < end && isInvisible(s.charCodeAt(start))) start++;
  while (end > start && isInvisible(s.charCodeAt(end - 1))) end--;
  if (start === end || end - start > MAX_LENGTH) return '';
  for (let i = start; i < end; i++) {
    const c = s.charCodeAt(i);
    if (isInvisible(c) || c === 0x5c) return ''; // 0x5c: backslash
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = i + 1 < end ? s.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) return ''; // unpaired high surrogate
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      return ''; // unpaired low surrogate
    }
  }
  return s.slice(start, end);
}

function isAllowedAuthority(authority) {
  if (IPV6_AUTHORITY.test(authority)) return true;
  const m = NAME_AUTHORITY.exec(authority);
  if (!m) return false;
  return !NUMERIC_LAST_LABEL.test(m[1]) || IPV4.test(m[1]);
}

function isHttpUrl(url) {
  const m = HTTP_AUTHORITY.exec(url);
  if (!m || !isAllowedAuthority(m[1])) return false;
  try {
    const parsed = new URL(url);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname !== '';
  } catch {
    return false;
  }
}

/** Image sources: an http(s) URL or a site-relative path (see the URL rule above), otherwise ''. */
export function safeUrl(value) {
  const url = cleanUrl(value);
  return url && (SITE_PATH.test(url) || isHttpUrl(url)) ? url : '';
}

/** Link hrefs: what safeUrl() allows, plus `mailto:` and `tel:`, otherwise ''. */
export function safeLinkUrl(value) {
  const url = cleanUrl(value);
  return url && (SITE_PATH.test(url) || LINK_SCHEME.test(url) || isHttpUrl(url)) ? url : '';
}

/** Keeps only the variant names a block declares; anything else falls back to the first. */
export function pickVariant(value, allowed) {
  return allowed.includes(value) ? value : allowed[0];
}

export function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Normalises a list of media items coming from the dialog or from parsed HTML. */
export function cleanItems(items) {
  if (!Array.isArray(items)) return [];
  return items
    .map((it) => ({
      src: safeUrl(it?.src),
      alt: String(it?.alt ?? '').trim(),
      caption: String(it?.caption ?? '').trim(),
    }))
    .filter((it) => it.src);
}

/** Reads figure > img + figcaption children back into media items. */
export function readFigures(element, figureSelector) {
  return cleanItems(
    [...element.querySelectorAll(figureSelector)].map((fig) => {
      const img = fig.querySelector('img');
      return {
        src: img?.getAttribute('src'),
        alt: img?.getAttribute('alt'),
        caption: fig.querySelector('figcaption')?.textContent,
      };
    }),
  );
}

/** Renders media items as ProseMirror DOM specs. */
export function figureSpecs(items, figureClass) {
  return cleanItems(items).map((it) => {
    const spec = ['figure', { class: figureClass }, ['img', { src: it.src, alt: it.alt, loading: 'lazy' }]];
    if (it.caption) spec.push(['figcaption', { class: 'se-figure__caption' }, it.caption]);
    return spec;
  });
}

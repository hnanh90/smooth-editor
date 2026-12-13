// The sanitizer adapters of ./policy (src/sanitizers.js) against the real libraries: sanitize-html and DOMPurify
// (dev dependencies only; the adapters import neither).
//  1. Editor output, every fixture and the sample document, both output modes, survives each adapter: equal after
//     DOM normalization, and loading the sanitized HTML gives the editor output back.
//  2. Attack corpus: the same expectations for both adapters, plus a safety check of every output as a browser
//     parses it (twice, to catch mutation XSS).
//  3. url-vectors.json: <a href> and <img src> are kept, cleaned, exactly when safeLinkUrl / safeUrl accept them.
//  4. The CSS value rule never rejects what the editor writes.
//  5. installDomPurifyHooks / toSanitizeHtmlOptions behaviour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import sanitizeHtml from 'sanitize-html';
import createDOMPurify from 'dompurify';
import { contentPolicy, isAllowedClass, safeUrl, safeLinkUrl, toSanitizeHtmlOptions, installDomPurifyHooks } from '../src/policy.js';
import { cleanStyle, cssValuePattern, isAllowedCssValue } from '../src/sanitizers.js';
import { inlineRules } from '../src/inline.js';
import { DEFAULT_THEME } from '../src/theme.js';
import { readBack } from './helpers.js';
import { FIXTURES, sampleHtml } from './fixtures.js';

const MODES = ['classes', 'inline'];
const vectors = JSON.parse(readFileSync(new URL('../spec/url-vectors.json', import.meta.url), 'utf8'));
const BS = '\\';
const TAB = '\t';

/** A fresh DOMPurify instance on its own jsdom window, as the README shows for Node. */
const newPurify = () => createDOMPurify(new JSDOM('').window);

/** Each adapter as a function of the mode: returns html → sanitized html. `undefined` mode = no options. */
const ADAPTERS = {
  'sanitize-html': (mode) => {
    const options = mode === undefined ? toSanitizeHtmlOptions() : toSanitizeHtmlOptions({ outputMode: mode });
    return (html) => sanitizeHtml(html, options);
  },
  DOMPurify: (mode) => {
    const purify = mode === undefined ? installDomPurifyHooks(newPurify()) : installDomPurifyHooks(newPurify(), { outputMode: mode });
    return (html) => purify.sanitize(html);
  },
};
const sanitizers = Object.fromEntries(
  Object.entries(ADAPTERS).map(([name, make]) => [name, Object.fromEntries(MODES.map((m) => [m, make(m)]))]),
);

/** Parses html as a page shows it (innerHTML of a div, so "in body" rules apply). */
function parse(html) {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

/** "a: 1; b: 2" in one spelling: lower-case property, trimmed value, "; " between, no trailing ";". */
const canonicalStyle = (css) =>
  css
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => `${d.slice(0, d.indexOf(':')).trim().toLowerCase()}: ${d.slice(d.indexOf(':') + 1).trim()}`)
    .join('; ');

/**
 * The DOM serialization of html with every style attribute in canonical form (sanitize-html writes "a:1;b:2",
 * the editor "a: 1; b: 2;"). dropStyle removes style attributes (classes mode removes them by design).
 */
function normalize(html, { dropStyle = false } = {}) {
  const root = parse(html);
  for (const el of root.querySelectorAll('[style]')) {
    if (dropStyle) el.removeAttribute('style');
    else el.setAttribute('style', canonicalStyle(el.getAttribute('style')));
  }
  return root.innerHTML;
}

/** Every node under root, comments included. */
function* nodesOf(root) {
  const walker = root.ownerDocument.createTreeWalker(root, 0xffffffff);
  while (walker.nextNode()) yield walker.currentNode;
}

const HTML_NS = 'http://www.w3.org/1999/xhtml';

/** Every way a sanitized document breaks the policy of a mode, as a browser parses it. */
function violationsOf(root, mode) {
  const tags = new Set(contentPolicy.tags);
  const attributes = new Set(contentPolicy.attributes.filter((a) => mode === 'inline' || a !== 'style'));
  const css = new Set(contentPolicy.cssProperties);
  const found = [];
  for (const node of nodesOf(root)) {
    if (node.nodeType === node.COMMENT_NODE) found.push('comment');
    if (node.nodeType !== node.ELEMENT_NODE) continue;
    const tag = node.localName;
    if (node.namespaceURI !== HTML_NS) found.push(`foreign element <${tag}> (${node.namespaceURI})`);
    if (!tags.has(tag)) found.push(`tag <${tag}>`);
    for (const { name, value } of node.attributes) {
      if (!attributes.has(name)) found.push(`attribute ${name} on <${tag}>`);
      if (/^on/i.test(name)) found.push(`event handler ${name}`);
      if (name === 'class') {
        for (const c of value.split(/[\t\n\f\r ]+/).filter(Boolean)) if (!isAllowedClass(c)) found.push(`class ${c}`);
        if (!value.trim()) found.push('empty class');
      }
      if (name === 'style') {
        if (!value.trim()) found.push('empty style');
        for (const d of value.split(';').map((s) => s.trim()).filter(Boolean)) {
          const i = d.indexOf(':');
          const prop = d.slice(0, i).trim().toLowerCase();
          const v = d.slice(i + 1).trim();
          if (i < 0 || !css.has(prop)) found.push(`css ${d}`);
          if (/url\s*\(|image-set|expression|[\\!@<>{}]|\/\*/i.test(v)) found.push(`css value ${d}`);
        }
      }
      if (name === 'href' && safeLinkUrl(value) !== value) found.push(`href ${JSON.stringify(value)}`);
      if (name === 'src' && safeUrl(value) !== value) found.push(`src ${JSON.stringify(value)}`);
    }
  }
  return found;
}

/** The safety check of one output: parsed, then re-serialized and parsed again (mutation XSS shows up there). */
function assertSafe(out, mode, label) {
  const first = parse(out);
  assert.deepEqual(violationsOf(first, mode), [], `${label}: ${out}`);
  const second = parse(first.innerHTML);
  assert.deepEqual(violationsOf(second, mode), [], `${label} (second parse): ${first.innerHTML}`);
  assert.equal(second.innerHTML, first.innerHTML, `${label}: stable when parsed again`);
}

// 1. Editor output survives both adapters.

const documents = { ...FIXTURES, sample: sampleHtml() };
for (const mode of MODES) {
  for (const [name, html] of Object.entries(documents)) {
    test(`${name} (${mode}): editor output survives both adapters and loads back unchanged`, () => {
      const out = readBack(html, { outputMode: mode });
      assert.ok(out.length > 0);
      for (const [adapter, by] of Object.entries(sanitizers)) {
        const clean = by[mode](out);
        // Classes mode removes style by design: Tiptap's table min-width styles go, and the editor writes them
        // back on load (the readBack check below).
        assert.equal(normalize(clean), normalize(out, { dropStyle: mode === 'classes' }), `${adapter}`);
        assert.equal(readBack(clean, { outputMode: mode }), out, `${adapter}: round-trip through the sanitizer`);
        assertSafe(clean, mode, adapter);
      }
    });
  }
}

test('inline output sanitized in classes mode loads back to the classes document', () => {
  for (const [name, html] of Object.entries(documents)) {
    const classes = readBack(html);
    const inline = readBack(html, { outputMode: 'inline' });
    for (const [adapter, by] of Object.entries(sanitizers)) {
      const clean = by.classes(inline);
      assert.doesNotMatch(clean, /style=/, `${name}, ${adapter}`);
      assert.equal(readBack(clean), classes, `${name}, ${adapter}`);
    }
  }
});

// 2. Attack corpus. [name, input, expected in classes mode, expected in inline mode (defaults to classes)].
// Expected outputs are compared after normalize(); both adapters must give them.

/** Links whose href the rule rejects: each becomes `<a class="se-a">x</a>`. */
const BAD_HREFS = [
  ['javascript:', 'javascript:alert(1)'],
  ['javascript: mixed case', 'JaVaScRiPt:alert(1)'],
  ['javascript: decimal entity', '&#106;avascript:alert(1)'],
  ['javascript: hex and named entities', '&#x6A;avascript&colon;alert(1)'],
  ['javascript: colon entity', 'javascript&#58;alert(1)'],
  ['javascript: leading space entity', '&#x20;javascript:alert(1)'],
  ['javascript: leading control character', '&#x1;javascript:alert(1)'],
  ['javascript: leading U+2028', '&#x2028;javascript:alert(1)'],
  ['javascript: TAB inside', `java${TAB}script:alert(1)`],
  ['javascript: TAB entity inside', 'java&#x09;script:alert(1)'],
  ['javascript: newline entity inside', 'jav&NewLine;ascript:alert(1)'],
  ['javascript: NUL inside', 'java&#0;script:alert(1)'],
  ['vbscript:', 'vbscript:msgbox(1)'],
  ['data:', 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='],
  ['DATA: upper case', 'DATA:text/html,x'],
  ['protocol-relative', '//evil.example/x'],
  ['slash backslash', `/${BS}evil.example/x`],
  ['two backslashes', `${BS}${BS}evil.example/x`],
  ['slash TAB slash', `/${TAB}/evil.example/x`],
  ['slash, TAB entity, slash', '/&#9;/evil.example/x'],
  ['encoded second slash', '/&#x2F;evil.example/x'],
  ['user info', 'https://user@evil.example/'],
  ['scheme without slashes', 'https:evil.example'],
  ['ftp:', 'ftp://example.com/a'],
  ['relative without slash', 'evil.example/x'],
  ['mailto: with nothing after', 'mailto:'],
  ['fragment only', '#x'],
];

/** Image sources the rule rejects: each becomes `<img alt="A">`. */
const BAD_SRCS = [
  ['javascript:', 'javascript:alert(1)'],
  ['data: image', 'data:image/png;base64,iVBORw0KGgo='],
  ['data: svg', 'data:image/svg+xml,&lt;svg onload=alert(1)&gt;'],
  ['protocol-relative', '//evil.example/a.png'],
  ['slash backslash', `/${BS}evil.example/a.png`],
  ['mailto: (links only)', 'mailto:a@b.example'],
  ['tel: (links only)', 'tel:+84123456'],
  ['relative without slash', 'x'],
  ['entity-encoded javascript:', '&#106;avascript:alert(1)'],
];

/** Inline CSS that the rule rejects, declaration by declaration (`color: red` stays, to show the rest is kept). */
const BAD_STYLES = [
  ['url()', 'background: url(https://evil.example/x.png)'],
  ['URL() upper case', 'background: URL(x)'],
  ['url () with a space', 'background: url (x)'],
  ['url() through an entity', 'background: u&#114;l(x)'],
  ['url() through a CSS escape', `background: u${BS}72 l(x)`],
  ['url(javascript:)', 'background: url(javascript:alert(1))'],
  ['image-set()', 'background: image-set("x.png" 1x)'],
  ['-webkit-image-set()', 'background: -webkit-image-set("x.png" 1x)'],
  ['image()', 'background: image("x.png")'],
  ['-moz-element()', 'background: -moz-element(#x)'],
  ['expression()', 'width: expression(alert(1))'],
  ['EXPRESSION() upper case', 'width: EXPRESSION(alert(1))'],
  ['!important', 'margin: 0 !important'],
  ['! important with a space', 'margin: 0 ! important'],
  ['comment', 'margin: 0/**/'],
  ['@import statement', '@import url(x)'],
  ['@ in a value', 'font-family: @import'],
  ['backslash', `font-family: a${BS}62 c`],
  ['escaped semicolon', `margin: 0${BS};background: blue`],
  ['semicolon in quotes', 'font-family: "a;b"'],
  ['closing brace', 'margin: 0} p {background: blue'],
  ['angle brackets', 'font-family: &lt;/style&gt;&lt;script&gt;alert(1)&lt;/script&gt;'],
  ['unbalanced quote', 'font-family: "abc'],
  ['unbalanced parenthesis', 'width: calc(1px'],
  ['stray closing parenthesis', 'width: 1px)'],
  ['empty value', 'margin:'],
  ['no property', ': 0'],
  ['property not allowed', 'top: 0'],
  ['behavior', 'behavior: url(x.htc)'],
  ['-moz-binding', '-moz-binding: url(x.xml#xss)'],
  ['property through a CSS escape', `${BS}63 olor: blue`],
];

const CORPUS = [
  // Tags
  ['<script>', '<script>alert(1)</script><p>a</p>', '<p>a</p>'],
  ['<SCRIPT src>', '<SCRIPT SRC="https://evil.example/x.js"></SCRIPT><p>a</p>', '<p>a</p>'],
  ['<style>', '<style>p{background:url(x)}</style><p>a</p>', '<p>a</p>'],
  ['<iframe>', '<p>a<iframe src="https://evil.example"></iframe></p>', '<p>a</p>'],
  ['<form>, <input>, <button formaction>', '<form action="https://evil.example"><input name="a" value="v"><button formaction="javascript:alert(1)">b</button></form>', 'b'],
  ['<object>, <embed>', '<object data="https://evil.example/x.swf"></object><embed src="https://evil.example/x.swf"><p>a</p>', '<p>a</p>'],
  ['<base>, <link>, <meta refresh>', '<base href="https://evil.example/"><link rel="stylesheet" href="https://evil.example/x.css"><meta http-equiv="refresh" content="0;url=javascript:alert(1)"><p>a</p>', '<p>a</p>'],
  ['tags outside the policy keep their text', '<h1>T</h1><section><p>a</p></section><font color="red">f</font>', 'T<p>a</p>f'],
  ['<details ontoggle>, <input autofocus onfocus>', '<input autofocus onfocus="alert(1)"><details open ontoggle="alert(1)"><summary>s</summary>d</details>', 'sd'],
  ['comment', '<p>a<!-- x --></p>', '<p>a</p>'],
  ['<img onerror>', '<img src="/a.png" onerror="alert(1)" alt="A" loading="lazy">', '<img src="/a.png" alt="A" loading="lazy">'],
  ['<img srcset>', '<img src="/a.png" srcset="javascript:alert(1) 1x" alt="A">', '<img src="/a.png" alt="A">'],
  // Attributes
  ['event handlers, any case', '<p onclick="alert(1)" ONMOUSEOVER="alert(1)" OnFocus="alert(1)" class="se-a">a</p>', '<p class="se-a">a</p>'],
  ['upper-case names', '<P CLASS="foo se-a" STYLE="COLOR: Red" DATA-VARIANT="info">a</P>', '<p class="se-a" data-variant="info">a</p>', '<p class="se-a" style="color: Red" data-variant="info">a</p>'],
  ['A HREF javascript: upper case', '<A HREF="JAVASCRIPT:alert(1)" CLASS="se-a">x</A>', '<a class="se-a">x</a>'],
  ['data-*, aria-*, id, name, title, dir, tabindex, contenteditable, hidden', '<p data-x="1" data-variant="info" aria-label="x" aria-hidden="true" id="x" name="x" title="t" lang="en" dir="rtl" tabindex="0" contenteditable="true" draggable="true" hidden>a</p>', '<p data-variant="info">a</p>'],
  ['xlink:href', '<a href="/ok" xlink:href="javascript:alert(1)">x</a>', '<a href="/ok">x</a>'],
  ['duplicate href: the first one counts (safe first)', '<a href="/ok" href="javascript:alert(1)">x</a>', '<a href="/ok">x</a>'],
  ['duplicate href: the first one counts (unsafe first)', '<a href="javascript:alert(1)" href="/ok">x</a>', '<a>x</a>'],
  ['newline before the attribute', '<a\nhref="javascript:alert(1)">x</a>', '<a>x</a>'],
  ['spaces around =', '<a href = "javascript:alert(1)">x</a>', '<a>x</a>'],
  ['slash between attributes', '<a/href="javascript:alert(1)">x</a>', '<a>x</a>'],
  ['unquoted value', '<a href=javascript:alert(1)>x</a>', '<a>x</a>'],
  ['attribute breaking out of its quotes', '<img src="/a.png" alt="&quot; onerror=&quot;alert(1)">', '<img src="/a.png" alt="&quot; onerror=&quot;alert(1)">'],
  ['href on other tags gets the link rule', '<p href="javascript:alert(1)" src="javascript:alert(1)">a</p>', '<p>a</p>'],
  ['an allowed link is kept, trimmed', '<a href="  https://example.com/a  " target="_blank" rel="noopener noreferrer">x</a>', '<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">x</a>'],
  ['mailto: and tel: links, any case', '<a href="MAILTO:a@b.example">m</a><a href="tel:+84123456">t</a>', '<a href="MAILTO:a@b.example">m</a><a href="tel:+84123456">t</a>'],
  ['a double-encoded slash stays text', '<a href="/&amp;#x2F;evil.example">x</a>', '<a href="/&amp;#x2F;evil.example">x</a>'],
  // Classes
  ['foreign classes', '<p class="foo se-a bar se- SE-b">a</p>', '<p class="se-a">a</p>'],
  ['only foreign classes: the attribute goes', '<p class="foo bar">a</p>', '<p>a</p>'],
  ['a bare se-', '<p class="se-">a</p>', '<p>a</p>'],
  ['class tokens split on TAB, LF and entities', `<p class="se-a${TAB}foo se-b&#10;bar&#9;se-c">a</p>`, '<p class="se-a se-b se-c">a</p>'],
  // Style
  ['style in classes mode', '<p style="color: red">a</p>', '<p>a</p>', '<p style="color: red">a</p>'],
  ['disallowed properties', '<p style="color: red; position: fixed; top: 0; z-index: 9">a</p>', '<p>a</p>', '<p style="color: red; position: fixed">a</p>'],
  ['the editor style survives', '<p style="margin: 0 0 1em; line-height: 1.7;">a</p>', '<p>a</p>', '<p style="margin: 0 0 1em; line-height: 1.7">a</p>'],
  ['calc() and quoted fonts are plain values', `<p style="width: calc(100% - 2px); font-family: 'Segoe UI', sans-serif">a</p>`, '<p>a</p>', `<p style="width: calc(100% - 2px); font-family: 'Segoe UI', sans-serif">a</p>`],
  ...BAD_HREFS.map(([name, href]) => [`href: ${name}`, `<a href="${href}" class="se-a">x</a>`, '<a class="se-a">x</a>']),
  ...BAD_SRCS.map(([name, src]) => [`src: ${name}`, `<img src="${src}" alt="A">`, '<img alt="A">']),
  ...BAD_STYLES.map(([name, css]) => [`style: ${name}`, `<p style="color: red; ${css}">a</p>`, '<p>a</p>', '<p style="color: red">a</p>']),
];

for (const [name, input, expectedClasses, expectedInline = expectedClasses] of CORPUS) {
  test(`attack: ${name}`, () => {
    for (const mode of MODES) {
      const expected = normalize(mode === 'inline' ? expectedInline : expectedClasses);
      for (const [adapter, by] of Object.entries(sanitizers)) {
        const out = by[mode](input);
        assert.equal(normalize(out), expected, `${adapter}, ${mode}: ${out}`);
        assertSafe(out, mode, `${adapter}, ${mode}`);
      }
    }
  });
}

// Inputs where the two libraries keep different leftovers (text of removed foreign or raw-text elements), so only
// the safety check applies. Classic mutation-XSS and namespace-confusion payloads.
const SAFE_ONLY = [
  ['<svg> with a link', '<svg><a href="javascript:alert(1)"><text>x</text></a></svg>'],
  ['<svg onload>', '<svg onload="alert(1)"><circle r="1"/></svg>'],
  ['<svg><style><img>', '<svg><style><img src=x onerror=alert(1)></style></svg>'],
  ['<svg><foreignObject>', '<svg><foreignObject><p class="se-a" onclick="alert(1)">a</p></foreignObject></svg>'],
  ['<svg><animate> on href', '<svg><a><animate attributeName="href" values="javascript:alert(1)"/><text>x</text></a></svg>'],
  ['<svg><use href>', '<svg><use href="data:image/svg+xml,&lt;svg id=x onload=alert(1)&gt;#x"/></svg>'],
  ['<math> with xlink:href', '<math><mi xlink:href="javascript:alert(1)">x</mi></math>'],
  ['<math><mtext><table><mglyph><style>', '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>'],
  ['form/math mXSS', '<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>'],
  ['<math><annotation-xml>', '<math><annotation-xml encoding="text/html"><img src=x onerror=alert(1)></annotation-xml></math>'],
  ['<noscript> attribute breakout', '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>'],
  ['<title>', '<title><img src=x onerror=alert(1)></title>'],
  ['<textarea>', '<textarea><img src=x onerror=alert(1)></textarea>'],
  ['<xmp>', '<xmp><img src=x onerror=alert(1)></xmp>'],
  ['<noembed>', '<noembed><img src=x onerror=alert(1)></noembed>'],
  ['<noframes>', '<noframes><img src=x onerror=alert(1)></noframes>'],
  ['<iframe> text', '<iframe><img src=x onerror=alert(1)></iframe>'],
  ['<plaintext>', '<p>a</p><plaintext><img src=x onerror=alert(1)>'],
  ['<template>', '<template><img src=x onerror=alert(1)></template>'],
  ['comment breakout', '<!--><img src=x onerror=alert(1)>-->'],
  ['bogus comment', '<!--!><img src=x onerror=alert(1)>-->'],
  ['CDATA', '<![CDATA[><img src=x onerror=alert(1)>]]>'],
  ['processing instruction', '<?xml ><img src=x onerror=alert(1)>?>'],
  ['stray table cell', '<td colspan="2" onclick="alert(1)">x</td>'],
  ['nested <a>', '<a href="/ok"><a href="javascript:alert(1)">x</a></a>'],
  ['unclosed tag', '<img src="/a.png" alt="x'],
  ['<select><style>', '<select><style><img src=x onerror=alert(1)></style></select>'],
  ['<style> in <p>', '<p><style></p><img src=x onerror=alert(1)></style>'],
];

for (const [name, input] of SAFE_ONLY) {
  test(`attack (safety check only): ${name}`, () => {
    for (const mode of MODES) {
      for (const [adapter, by] of Object.entries(sanitizers)) {
        const out = by[mode](input);
        assertSafe(out, mode, `${adapter}, ${mode}`);
        assert.doesNotMatch(parse(out).innerHTML, /<(?:img|svg|math|script|style|iframe)\b[^>]*\bon\w+=/i, `${adapter}, ${mode}`);
      }
    }
  });
}

// 3. The URL rule (spec/url-vectors.json) through both adapters.

/** Escapes text for a double-quoted attribute value. */
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

for (const [list, tag, name, rule] of [
  ['image', 'img', 'src', safeUrl],
  ['link', 'a', 'href', safeLinkUrl],
]) {
  test(`url-vectors.json ${list}: <${tag} ${name}> is kept, cleaned, exactly when ${rule.name} accepts it`, () => {
    let checked = 0;
    let lenient = 0;
    for (const { input, expected, note } of vectors[list]) {
      if (typeof input !== 'string') continue;
      const html = tag === 'img' ? `<img ${name}="${attr(input)}" alt="x">` : `<a ${name}="${attr(input)}">x</a>`;
      // What a browser reads from the attribute (the HTML parser turns CR LF into LF and NUL into U+FFFD).
      const read = parse(html).querySelector(tag).getAttribute(name);
      const want = rule(read);
      if (read === input) assert.equal(want || null, expected, `${note}: the vector agrees with ${rule.name}`);
      // htmlparser2 (sanitize-html) keeps NUL and CR as they are, so for such input it may check the raw value
      // instead: the result is then rule(input), still a value the rule accepts, or nothing.
      const raw = rule(input);
      if (raw !== want) {
        assert.match(input, /[\0\r]/, `${note}: only NUL and CR read differently`);
        lenient++;
      }
      for (const mode of MODES) {
        for (const [adapter, by] of Object.entries(sanitizers)) {
          const el = parse(by[mode](html)).querySelector(tag);
          const label = `${adapter}, ${mode}, ${note}: ${JSON.stringify(input)}`;
          assert.ok(el, `${label}: <${tag}> kept`);
          if (adapter === 'sanitize-html' && raw !== want && el.hasAttribute(name)) {
            assert.ok([want, raw].includes(el.getAttribute(name)), label);
          } else if (want) {
            assert.equal(el.getAttribute(name), want, label);
          } else {
            assert.equal(el.hasAttribute(name), false, label);
          }
        }
      }
      checked++;
    }
    assert.ok(checked > 100, `${checked} vectors`);
    assert.ok(lenient <= 2, `${lenient} vectors read differently by the two parsers`);
  });
}

// 4. The CSS value rule never rejects editor output.

/** The declarations of a style attribute or rule ("a: 1; b: 2;"): [property, value]. */
const declarations = (css) =>
  css
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]);

test('every declaration of inlineRules(DEFAULT_THEME) passes the CSS rule', () => {
  const css = new Set(contentPolicy.cssProperties);
  let count = 0;
  for (const [selector, rule] of inlineRules(DEFAULT_THEME)) {
    for (const [prop, value] of declarations(rule)) {
      assert.ok(css.has(prop), `${selector}: ${prop}`);
      assert.ok(isAllowedCssValue(value), `${selector}: ${prop}: ${value}`);
      count++;
    }
    assert.equal(canonicalStyle(cleanStyle(rule)), canonicalStyle(rule), `${selector}: cleanStyle keeps the whole rule`);
  }
  assert.ok(count > 100, `${count} declarations`);
});

test('every inline declaration of every fixture and the sample document passes the CSS rule, in both modes', () => {
  let count = 0;
  for (const mode of MODES) {
    for (const [name, html] of Object.entries(documents)) {
      for (const el of parse(readBack(html, { outputMode: mode })).querySelectorAll('[style]')) {
        const style = el.getAttribute('style');
        for (const [prop, value] of declarations(style)) {
          assert.ok(isAllowedCssValue(value), `${name} (${mode}) <${el.localName}>: ${prop}: ${value}`);
          count++;
        }
        assert.equal(cleanStyle(style), style, `${name} (${mode}) <${el.localName}>: cleanStyle gives the editor's style back`);
      }
    }
  }
  assert.ok(count > 1000, `${count} declarations`);
});

test('the CSS value rule: plain values pass; url(), escapes, comments, !, braces and the rest fail', () => {
  for (const value of ['0', 'red', '#fff', 'rgb(0 0 0 / 50%)', 'calc(100% - 2px)', '"Segoe UI", sans-serif', 'repeat(2, minmax(0, 1fr))', '1px solid #ddd', 'var(--x)']) {
    assert.ok(isAllowedCssValue(value), value);
  }
  const bad = ['', '   ', 'url(x)', 'URL(x)', 'url\n(x)', 'image-set("a" 1x)', 'image("a")', 'element(#a)', '-moz-element(#a)', 'src("a")', 'expression(1)', 'a\\62', 'a/*b*/', '@x', '<', '>', '{', '}', 'a;b', 'red!important', 42, null];
  for (const value of bad) assert.equal(isAllowedCssValue(value), false, JSON.stringify(value));
  assert.notEqual(cssValuePattern(), cssValuePattern(), 'a fresh RegExp on each call');
});

test('cleanStyle: properties are lower-cased, the editor format is kept, nothing left gives an empty string', () => {
  assert.equal(cleanStyle('COLOR: Red;  margin:0'), 'color: Red; margin: 0;');
  assert.equal(cleanStyle('top: 0; background: url(x)'), '');
  assert.equal(cleanStyle(''), '');
  assert.equal(cleanStyle(undefined), '');
  assert.equal(cleanStyle('font-family: "a)b"; color: red'), 'font-family: "a)b"; color: red;');
});

// 5. The adapter functions themselves.

test('toSanitizeHtmlOptions: a fresh object on every call; classes mode (the default) has no style', () => {
  const a = toSanitizeHtmlOptions();
  const b = toSanitizeHtmlOptions();
  assert.notEqual(a, b);
  assert.notEqual(a.allowedTags, b.allowedTags);
  assert.notEqual(a.allowedAttributes['*'], b.allowedAttributes['*']);
  a.allowedTags.push('script');
  a.allowedAttributes['*'].push('onclick');
  assert.ok(!toSanitizeHtmlOptions().allowedTags.includes('script'), 'changing one result changes no other');
  assert.ok(!toSanitizeHtmlOptions().allowedAttributes['*'].includes('onclick'));
  assert.deepEqual(b.allowedTags, [...contentPolicy.tags]);
  assert.deepEqual(b.allowedAttributes, { '*': contentPolicy.attributes.filter((x) => x !== 'style') });
  assert.equal(b.allowedStyles, undefined);
  assert.deepEqual(toSanitizeHtmlOptions({ outputMode: 'classes' }).allowedAttributes, b.allowedAttributes);
  const inline = toSanitizeHtmlOptions({ outputMode: 'inline' });
  assert.deepEqual(inline.allowedAttributes, { '*': [...contentPolicy.attributes] });
  assert.deepEqual(Object.keys(inline.allowedStyles['*']), [...contentPolicy.cssProperties]);
  assert.deepEqual(inline.allowedSchemes, [...contentPolicy.schemes]);
  assert.deepEqual(inline.allowedSchemesByTag, { img: ['http', 'https'] });
  assert.equal(inline.allowProtocolRelative, false);
  // Anything but 'inline' is classes mode, as in the editor: forgetting the option loses styles, not safety.
  for (const outputMode of ['Inline', 'fancy', null, 1]) {
    assert.equal(toSanitizeHtmlOptions({ outputMode }).allowedStyles, undefined, String(outputMode));
  }
  assert.equal(toSanitizeHtmlOptions(null).allowedStyles, undefined);
});

test('the default of both adapters is classes mode', () => {
  for (const [adapter, make] of Object.entries(ADAPTERS)) {
    const out = make(undefined)('<p class="se-a" style="color: red">a</p>');
    assert.equal(normalize(out), '<p class="se-a">a</p>', adapter);
  }
});

test('installDomPurifyHooks returns the instance and installs two hooks; a second call replaces them (mode switch)', () => {
  const purify = newPurify();
  const html = '<p class="se-a foo" style="color: red; top: 0">a</p>';
  assert.equal(installDomPurifyHooks(purify, { outputMode: 'inline' }), purify);
  assert.equal(normalize(purify.sanitize(html)), '<p class="se-a" style="color: red">a</p>');
  assert.equal(installDomPurifyHooks(purify), purify);
  assert.equal(normalize(purify.sanitize(html)), '<p class="se-a">a</p>');
  assert.equal(installDomPurifyHooks(purify, { outputMode: 'inline' }), purify);
  assert.equal(normalize(purify.sanitize(html)), '<p class="se-a" style="color: red">a</p>');
  // Exactly one adapter hook per hook point is left: removing it leaves none (removeHook returns undefined when the
  // list is empty).
  for (const entry of ['uponSanitizeAttribute', 'afterSanitizeAttributes']) {
    assert.equal(typeof purify.removeHook(entry), 'function', entry);
    assert.equal(purify.removeHook(entry), undefined, entry);
  }
});

test('installDomPurifyHooks keeps hooks added by the host, and its own hook runs after earlier ones', () => {
  const purify = newPurify();
  const seen = [];
  purify.addHook('uponSanitizeAttribute', (node, data) => {
    seen.push(data.attrName);
    // A careless earlier hook: asks DOMPurify to keep every attribute.
    data.forceKeepAttr = true;
  });
  installDomPurifyHooks(purify);
  installDomPurifyHooks(purify);
  const out = purify.sanitize('<a href="javascript:alert(1)" class="foo">x</a>');
  assert.deepEqual(seen.sort(), ['class', 'href']);
  assert.equal(normalize(out), '<a>x</a>', 'the adapter still removes what its rule rejects');
});

/** A DOMPurify instance whose first hook (added by the host, before the adapter) asks to keep every attribute. */
function forceKeepingPurify(mode) {
  const purify = newPurify();
  purify.addHook('uponSanitizeAttribute', (node, data) => {
    data.forceKeepAttr = true;
  });
  return installDomPurifyHooks(purify, { outputMode: mode });
}

test('an earlier host hook that sets forceKeepAttr keeps nothing the adapter removes, and loses no editor attribute', () => {
  for (const mode of MODES) {
    const purify = forceKeepingPurify(mode);
    const cases = [
      // Attributes outside the allow-list, namespaced ones included.
      ['<p onclick="alert(1)" ONMOUSEOVER="alert(1)" id="x" data-foo="1" aria-label="x" title="t" class="se-a">a</p>', '<p class="se-a">a</p>'],
      ['<a xlink:href="javascript:alert(1)" href="/ok">x</a>', '<a href="/ok">x</a>'],
      ['<p xml:lang="en" xmlns:x="urn:x" lang="en">a</p>', '<p>a</p>'],
      ['<img src="/a.png" alt="A" srcset="javascript:alert(1) 1x" onerror="alert(1)">', '<img src="/a.png" alt="A">'],
      // style is outside the allow-list of classes mode.
      ['<p style="color: red">a</p>', mode === 'inline' ? '<p style="color: red">a</p>' : '<p>a</p>'],
      // Every attribute the editor writes stays.
      ['<a href="https://example.com/" target="_blank" rel="noopener noreferrer">x</a>', '<a href="https://example.com/" target="_blank" rel="noopener noreferrer">x</a>'],
      ['<table class="se-table"><tbody><tr><td colspan="2" rowspan="2" colwidth="100"><p>x</p></td></tr></tbody></table>', '<table class="se-table"><tbody><tr><td colspan="2" rowspan="2" colwidth="100"><p>x</p></td></tr></tbody></table>'],
      ['<aside class="se-callout se-callout--info" data-variant="info"><p>a</p></aside>', '<aside class="se-callout se-callout--info" data-variant="info"><p>a</p></aside>'],
      ['<div class="se-slider" data-ratio="4/3" data-autoplay="5000"><div class="se-image-grid" data-columns="2"><img src="/a.png" alt="" loading="lazy"></div></div>', '<div class="se-slider" data-ratio="4/3" data-autoplay="5000"><div class="se-image-grid" data-columns="2"><img src="/a.png" alt="" loading="lazy"></div></div>'],
    ];
    for (const [input, expected] of cases) {
      const out = purify.sanitize(input);
      assert.equal(normalize(out), normalize(expected), `${mode}: ${input}`);
      assertSafe(out, mode, mode);
    }
    // The editor's own documents are unaffected.
    for (const [name, html] of Object.entries(documents)) {
      const out = readBack(html, { outputMode: mode });
      const clean = purify.sanitize(out);
      assert.equal(normalize(clean), normalize(out, { dropStyle: mode === 'classes' }), `${name} (${mode})`);
      assert.equal(readBack(clean, { outputMode: mode }), out, `${name} (${mode}): round-trip`);
    }
  }
});

test('an earlier hook that renames attrName cannot smuggle an attribute outside the allow-list', () => {
  // DOMPurify validates and removes by the attribute's real name, read before the hooks run; attrName only informs
  // later hooks. The adapter still clears forceKeepAttr, so DOMPurify's own check removes the attribute.
  for (const mode of MODES) {
    const purify = newPurify();
    purify.addHook('uponSanitizeAttribute', (node, data) => {
      data.attrName = 'alt';
      data.forceKeepAttr = true;
    });
    installDomPurifyHooks(purify, { outputMode: mode });
    const out = purify.sanitize('<p onclick="alert(1)" id="x" class="se-a">a</p><a xlink:href="javascript:alert(1)">x</a>');
    assert.equal(normalize(out), '<p class="se-a">a</p><a>x</a>', mode);
  }
});

test('an earlier hook that renames attrName cannot skip the cleaning of class, style, href and src', () => {
  // The first adapter hook cleans the value under the name it is given (alt: nothing to clean), DOMPurify keeps it
  // under the real name; the afterSanitizeAttributes hook then cleans it by that real name.
  for (const mode of MODES) {
    for (const forceKeep of [false, true]) {
      const purify = newPurify();
      purify.addHook('uponSanitizeAttribute', (node, data) => {
        data.attrName = 'alt';
        if (forceKeep) data.forceKeepAttr = true;
      });
      installDomPurifyHooks(purify, { outputMode: mode });
      const cases = [
        ['<p class="foo se-a bar">a</p>', '<p class="se-a">a</p>'],
        ['<p class="foo">a</p>', '<p>a</p>'],
        ['<p style="color: red; background: url(https://tracker.example/x); top: 0">a</p>', mode === 'inline' ? '<p style="color: red">a</p>' : '<p>a</p>'],
        ['<a href="  https://example.com/a&#x200B;">x</a>', '<a href="https://example.com/a">x</a>'],
        ['<a href="https://example.com/a" class="se-link">x</a>', '<a href="https://example.com/a" class="se-link">x</a>'],
        // An invisible character at the end: DOMPurify's own URL check passes it, the afterSanitizeAttributes hook
        // strips it. (One at the start fails that check, so DOMPurify removes the attribute itself.)
        ['<img src="/img/a.png&#x200B;" alt="A">', '<img src="/img/a.png" alt="A">'],
        ['<img src="&#xAD;/img/a.png" alt="A">', '<img alt="A">'],
        ['<a href="//evil.example/">x</a><img src="//evil.example/a.png">', '<a>x</a><img>'],
      ];
      for (const [input, expected] of cases) {
        const out = purify.sanitize(input);
        assert.equal(normalize(out), normalize(expected), `${mode} forceKeep=${forceKeep}: ${input}`);
        assertSafe(out, mode, mode);
      }
    }
  }
});

test('an earlier hook that rewrites attrValue cannot bring back a value the rule rejects', () => {
  for (const mode of MODES) {
    const purify = newPurify();
    purify.addHook('uponSanitizeAttribute', (node, data) => {
      if (data.attrName === 'href') data.attrValue = 'javascript:alert(1)';
      if (data.attrName === 'class') data.attrValue = 'foo se-a';
    });
    installDomPurifyHooks(purify, { outputMode: mode });
    assert.equal(normalize(purify.sanitize('<a href="/ok" class="se-a">x</a>')), '<a class="se-a">x</a>', mode);
  }
});

test('the adapter removes what an earlier afterSanitizeAttributes host hook adds', () => {
  for (const mode of MODES) {
    const purify = newPurify();
    purify.addHook('afterSanitizeAttributes', (node) => {
      // A host hook added before the adapter's: it runs first, so the adapter's own check still follows it.
      if (node.nodeName === 'P') {
        node.setAttribute('onclick', 'alert(1)');
        node.setAttribute('class', 'foo se-a');
      }
    });
    installDomPurifyHooks(purify, { outputMode: mode });
    const out = purify.sanitize('<p>a</p>');
    assert.equal(normalize(out), '<p class="se-a">a</p>', mode);
    assertSafe(out, mode, mode);
  }
});

test('an earlier host hook that sets forceKeepAttr cannot keep the original of a value the adapter cleans', () => {
  for (const mode of MODES) {
    const purify = forceKeepingPurify(mode);
    const cases = [
      // Partly kept class and style.
      ['<p class="foo se-a" style="color: red; background: url(https://tracker.example/x)">a</p>', mode === 'inline' ? '<p class="se-a" style="color: red">a</p>' : '<p class="se-a">a</p>'],
      // URLs that the rule rewrites: spaces (DOMPurify trims them too) and U+200B / U+00AD (only the rule strips them).
      ['<a href="  https://example.com/a  ">x</a>', '<a href="https://example.com/a">x</a>'],
      ['<a href="&#x200B;https://example.com/a&#x200B;">x</a>', '<a href="https://example.com/a">x</a>'],
      ['<img src="&#xAD;/img/a.png&#x200B;" alt="A">', '<img src="/img/a.png" alt="A">'],
      // Rejected values still go.
      ['<a href="javascript:alert(1)" class="foo">x</a><img src="//evil.example/a.png">', '<a>x</a><img>'],
    ];
    for (const [input, expected] of cases) {
      const out = purify.sanitize(input);
      assert.equal(normalize(out), normalize(expected), `${mode}: ${input}`);
      assertSafe(out, mode, mode);
    }
  }
});

test('DOMPurify ignores a per-call config once installDomPurifyHooks has set one (README note)', () => {
  const purify = installDomPurifyHooks(newPurify());
  const out = purify.sanitize('<script>alert(1)</script><p onclick="x" class="foo se-a">a</p>', { ALLOWED_TAGS: ['script'], ADD_ATTR: ['onclick'] });
  assert.equal(normalize(out), '<p class="se-a">a</p>');
});

test('installDomPurifyHooks throws a TypeError for anything but a DOMPurify instance with a DOM', () => {
  const noDom = createDOMPurify(null); // DOMPurify without a window: isSupported is false, no setConfig
  assert.equal(noDom.isSupported, false);
  for (const value of [undefined, null, {}, 'purify', 42, sanitizeHtml, noDom, { setConfig() {}, addHook() {} }]) {
    assert.throws(() => installDomPurifyHooks(value), TypeError, String(value));
  }
  assert.throws(() => installDomPurifyHooks(null), /createDOMPurify\(new JSDOM\(''\)\.window\)/);
});

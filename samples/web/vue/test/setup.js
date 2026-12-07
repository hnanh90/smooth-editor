// Loaded with `node --import ./test/setup.js --test`: the core's jsdom setup (packages/core/test/setup.js), plus the
// DOM classes Vue reaches for. vModelText's compositionend handler dispatches `new Event('input')`, which jsdom's
// EventTarget accepts only from its own realm, and Vue checks `instanceof Document` / `ShadowRoot` / `SVGElement`.
// The core's setup keeps Node's Event; only these tests replace it.
import '../../../../packages/core/test/setup.js';

const { window } = globalThis;
for (const name of ['Event', 'CustomEvent', 'Document', 'ShadowRoot', 'SVGElement', 'Comment']) globalThis[name] = window[name];

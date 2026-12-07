// Loaded with `node --import ./test/setup.js --test`: the core's jsdom setup (packages/core/test/setup.js), plus the
// DOM classes React reaches for, and act() support. React DOM dispatches and checks jsdom's own Event classes (an
// EventTarget accepts events only from its own realm); the core's setup keeps Node's Event, only these tests replace it.
import '../../core/test/setup.js';

const { window } = globalThis;
for (const name of ['Event', 'CustomEvent', 'Document', 'ShadowRoot', 'SVGElement', 'Comment']) {
  globalThis[name] = window[name];
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

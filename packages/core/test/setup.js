// Loaded with `node --import ./test/setup.js --test`: gives Tiptap / ProseMirror a DOM before any editor module loads.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://localhost/', pretendToBeVisual: true });
const { window } = dom;

// Copy what editor code reaches for as globals. Node's own versions (URL, TextEncoder, Event, ...) stay.
const names = [
  'window', 'document', 'navigator', 'location', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  'Node', 'Text', 'Element', 'HTMLElement', 'HTMLAnchorElement', 'HTMLImageElement', 'HTMLTemplateElement',
  'DocumentFragment', 'Range', 'Selection', 'DOMParser', 'XMLSerializer', 'MutationObserver',
  'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'InputEvent', 'UIEvent', 'ClipboardEvent', 'DragEvent', 'CompositionEvent',
  'matchMedia', 'customElements',
];
for (const name of names) {
  if (globalThis[name] === undefined && window[name] !== undefined) {
    globalThis[name] = typeof window[name] === 'function' && /^[a-z]/.test(name) ? window[name].bind(window) : window[name];
  }
}

// jsdom has no layout. ProseMirror asks for rectangles when it focuses or scrolls the selection.
const rect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() { return this; } };
window.Range.prototype.getClientRects = () => [];
window.Range.prototype.getBoundingClientRect = () => rect;
window.Element.prototype.getClientRects ??= () => [];
window.document.elementFromPoint = () => null;

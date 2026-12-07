// Sliders on pages that DISPLAY SmoothEditor content: prev/next buttons, dots and optional autoplay.
// Without this, sliders still work as swipeable scroll-snap strips.
// ESM entry (dist/content.js, the ./content export); nothing touches the DOM at import time.
// The RCL ships content-auto.js instead, which calls enhanceSliders() by itself (wwwroot/smooth-content.js).
import en from '../locales/content/en.json' with { type: 'json' };
import vi from '../locales/content/vi.json' with { type: 'json' };
import { formatLabel } from './format.js';

/** Built-in label sets of the public-page script: `contentLocales.en` (the default) and `contentLocales.vi`. */
export const contentLocales = Object.freeze({ en: Object.freeze({ ...en }), vi: Object.freeze({ ...vi }) });

/** 'en' | 'vi' | a partial object (merged over English; unknown keys and non-string values are ignored). */
function resolveContentLabels(value) {
  if (value && typeof value === 'object') {
    const out = { ...contentLocales.en };
    for (const key of Object.keys(out)) {
      if (Object.prototype.hasOwnProperty.call(value, key) && typeof value[key] === 'string') out[key] = value[key];
    }
    return out;
  }
  return value === 'vi' ? contentLocales.vi : contentLocales.en;
}

/** The labels for the language of the nearest `lang` attribute: Vietnamese for `vi` and `vi-*`, else English. */
function labelsFor(el) {
  const lang = el.closest('[lang]')?.getAttribute('lang') ?? '';
  return /^vi(?:-|$)/i.test(lang.trim()) ? contentLocales.vi : contentLocales.en;
}

const READY = 'seReady';
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function enhance(slider, labels) {
  if (slider.dataset[READY]) return;
  const track = slider.querySelector('.se-slider__track');
  const slides = track ? [...track.querySelectorAll('.se-slide')] : [];
  if (slides.length < 2) return;
  const L = labels ?? labelsFor(slider);
  slider.dataset[READY] = '1';
  slider.setAttribute('role', 'region');
  slider.setAttribute('aria-roledescription', L.sliderRole);

  const index = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  const go = (i) => {
    const n = (i + slides.length) % slides.length;
    track.scrollTo({ left: n * track.clientWidth, behavior: reduceMotion() ? 'auto' : 'smooth' });
  };

  const mkButton = (cls, label, text, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('aria-label', label);
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  };
  const prev = mkButton('se-slider__nav se-slider__nav--prev', L.slidePrevious, '‹', () => go(index() - 1));
  const next = mkButton('se-slider__nav se-slider__nav--next', L.slideNext, '›', () => go(index() + 1));

  const dots = document.createElement('div');
  dots.className = 'se-slider__dots';
  const dotButtons = slides.map((_, i) => {
    const d = mkButton('se-slider__dot', formatLabel(L.slideNumber, i + 1), '', () => go(i));
    dots.appendChild(d);
    return d;
  });
  const mark = () => dotButtons.forEach((d, i) => d.setAttribute('aria-current', i === index() ? 'true' : 'false'));
  track.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true });
  mark();

  slider.append(prev, next, dots);

  const delay = Number.parseInt(slider.dataset.autoplay ?? '0', 10);
  if (delay >= 1000 && !reduceMotion()) {
    let timer = 0;
    const start = () => { stop(); timer = setInterval(() => go(index() + 1), delay); };
    const stop = () => clearInterval(timer);
    slider.addEventListener('mouseenter', stop);
    slider.addEventListener('mouseleave', start);
    slider.addEventListener('focusin', stop);
    slider.addEventListener('focusout', start);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    start();
  }
}

/**
 * Enhances every `.se-slider` in `root` (and `root` itself when it is one) that has at least two slides.
 * Sliders inside the editor (`.se-editor`) are left alone; calling it again skips sliders already done.
 * `labels`: 'en' | 'vi' | a partial object merged over English. Without it, each slider uses the language of
 * its nearest `lang` attribute (`vi…` → Vietnamese, anything else → English).
 */
export function enhanceSliders(root = document, { labels } = {}) {
  const fixed = labels === undefined ? null : resolveContentLabels(labels);
  const sliders = [...(root.querySelectorAll?.('.se-slider') ?? [])];
  if (root.matches?.('.se-slider')) sliders.unshift(root);
  for (const s of sliders) if (!s.closest('.se-editor')) enhance(s, fixed);
}

import { Node, mergeAttributes } from '@tiptap/core';
import { clampInt, cleanItems, figureSpecs, readFigures } from '../util.js';
import { SLIDER_RATIOS } from '../enums.js';
import { dialogNodeView } from './media-view.js';

/**
 * Image slider that works without JavaScript (CSS scroll-snap). The optional
 * smooth-content.js adds prev/next buttons, dots and autoplay on the public page.
 * <div class="se-slider" data-ratio="16/9" data-autoplay="5000">
 *   <div class="se-slider__track">
 *     <figure class="se-slide"><img …><figcaption class="se-figure__caption">…</figcaption></figure>
 *   </div>
 * </div>
 */
export const Slider = Node.create({
  name: 'slider',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      items: { default: [], rendered: false },
      ratio: { default: '16/9', rendered: false },
      autoplay: { default: 0, rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div.se-slider',
        priority: 1000,
        getAttrs: (el) => ({
          items: readFigures(el, 'figure.se-slide'),
          ratio: SLIDER_RATIOS.includes(el.getAttribute('data-ratio')) ? el.getAttribute('data-ratio') : '16/9',
          autoplay: clampInt(el.getAttribute('data-autoplay'), 0, 60000, 0),
        }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const ratio = SLIDER_RATIOS.includes(node.attrs.ratio) ? node.attrs.ratio : '16/9';
    const autoplay = clampInt(node.attrs.autoplay, 0, 60000, 0);
    const attrs = { class: 'se-slider', 'data-ratio': ratio };
    if (autoplay > 0) attrs['data-autoplay'] = String(autoplay);
    return [
      'div',
      mergeAttributes(HTMLAttributes, attrs),
      ['div', { class: 'se-slider__track' }, ...figureSpecs(node.attrs.items, 'se-slide')],
    ];
  },

  addNodeView() {
    return dialogNodeView('sliderEmpty');
  },
});

export const sliderDialog = {
  defaults: () => ({ items: [], ratio: '16/9', autoplay: 0 }),
  clean: (attrs) => ({
    items: cleanItems(attrs.items),
    ratio: SLIDER_RATIOS.includes(attrs.ratio) ? attrs.ratio : '16/9',
    autoplay: clampInt(attrs.autoplay, 0, 60000, 0),
  }),
};

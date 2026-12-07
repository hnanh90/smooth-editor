import { Node, mergeAttributes } from '@tiptap/core';
import { clampInt, cleanItems, figureSpecs, pickVariant, readFigures } from '../util.js';
import { GRID_ALIGNS, GRID_WIDTHS } from '../enums.js';
import { dialogNodeView } from './media-view.js';

const pickWidth = (v) => (GRID_WIDTHS.includes(Number(v)) ? Number(v) : 100);

/** Width and alignment only apply to a single-column grid (one image, resizable). */
function sizeClasses(attrs, columns) {
  if (columns !== 1) return '';
  const width = pickWidth(attrs.width);
  const align = pickVariant(attrs.align, GRID_ALIGNS);
  return `${width < 100 ? ` se-image-grid--w-${width}` : ''}${align !== 'left' ? ` se-image-grid--align-${align}` : ''}`;
}

/**
 * Responsive image grid:
 * <div class="se-image-grid se-image-grid--cols-3" data-columns="3">
 *   <figure class="se-figure"><img src alt loading="lazy"><figcaption class="se-figure__caption">…</figcaption></figure>
 * </div>
 * Columns collapse automatically on narrow screens (see smooth-content.css).
 */
export const ImageGrid = Node.create({
  name: 'imageGrid',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      items: { default: [], rendered: false },
      columns: { default: 3, rendered: false },
      width: { default: 100, rendered: false },
      align: { default: 'left', rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div.se-image-grid',
        priority: 1000,
        getAttrs: (el) => ({
          items: readFigures(el, 'figure.se-figure'),
          columns: clampInt(el.getAttribute('data-columns'), 1, 4, 3),
          width: GRID_WIDTHS.find((w) => el.classList.contains(`se-image-grid--w-${w}`)) ?? 100,
          align: GRID_ALIGNS.find((a) => el.classList.contains(`se-image-grid--align-${a}`)) ?? 'left',
        }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const columns = clampInt(node.attrs.columns, 1, 4, 3);
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: `se-image-grid se-image-grid--cols-${columns}${sizeClasses(node.attrs, columns)}`,
        'data-columns': String(columns),
      }),
      ...figureSpecs(node.attrs.items, 'se-figure'),
    ];
  },

  addNodeView() {
    return dialogNodeView('imageGridEmpty');
  },
});

export const imageGridDialog = {
  /** One image per table cell is the common case, so a grid inserted into a cell starts with 1 column. */
  defaults: (where) => ({ items: [], columns: where?.inTableCell ? 1 : 3, width: 100, align: 'left' }),
  clean: (attrs) => ({
    items: cleanItems(attrs.items),
    columns: clampInt(attrs.columns, 1, 4, 3),
    width: pickWidth(attrs.width),
    align: pickVariant(attrs.align, GRID_ALIGNS),
  }),
};

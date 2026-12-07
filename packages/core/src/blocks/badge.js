import { Node, mergeAttributes } from '@tiptap/core';
import { pickVariant } from '../util.js';
import { BADGE_VARIANTS } from '../enums.js';

/**
 * Inline pill label: <span class="se-badge se-badge--success" data-variant="success">Text</span>
 * Atom node, edited through the dialog (double-click it, or select it and press the toolbar button).
 */
export const Badge = Node.create({
  name: 'badge',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      text: { default: 'Badge', rendered: false },
      variant: { default: 'neutral', rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span.se-badge',
        priority: 1000,
        getAttrs: (el) => ({
          text: el.textContent.trim() || 'Badge',
          variant: pickVariant(el.getAttribute('data-variant'), BADGE_VARIANTS),
        }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const variant = pickVariant(node.attrs.variant, BADGE_VARIANTS);
    return [
      'span',
      mergeAttributes(HTMLAttributes, { class: `se-badge se-badge--${variant}`, 'data-variant': variant }),
      node.attrs.text,
    ];
  },

  renderText({ node }) {
    return node.attrs.text;
  },
});

export const badgeDialog = {
  defaults: () => ({ text: '', variant: 'success' }),
};

import { Node, mergeAttributes } from '@tiptap/core';
import { pickVariant } from '../util.js';
import { CALLOUT_VARIANTS } from '../enums.js';

/**
 * Highlighted box that holds normal blocks:
 * <aside class="se-callout se-callout--info" data-variant="info"><p>…</p></aside>
 */
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return { variant: { default: 'info', rendered: false } };
  },

  parseHTML() {
    return [
      {
        tag: 'aside.se-callout',
        priority: 1000,
        getAttrs: (el) => ({ variant: pickVariant(el.getAttribute('data-variant'), CALLOUT_VARIANTS) }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const variant = pickVariant(node.attrs.variant, CALLOUT_VARIANTS);
    return [
      'aside',
      mergeAttributes(HTMLAttributes, { class: `se-callout se-callout--${variant}`, 'data-variant': variant }),
      0,
    ];
  },

  addCommands() {
    return {
      /** Wraps the selection in a callout, or changes the variant when already inside one. */
      setCallout:
        (variant) =>
        ({ editor, commands }) => {
          const v = pickVariant(variant, CALLOUT_VARIANTS);
          if (editor.isActive(this.name)) return commands.updateAttributes(this.name, { variant: v });
          return commands.wrapIn(this.name, { variant: v });
        },
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },
});

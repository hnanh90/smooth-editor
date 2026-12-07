import { Node, mergeAttributes } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { pickVariant, safeUrl } from '../util.js';
import { MEDIA_SIDES, MEDIA_SIZES } from '../enums.js';

/** Depth of the media block that contains the selection, or 0. */
function mediaDepth($pos) {
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === 'media') return d;
  return 0;
}

/** Moves the cursor to a new empty line after the media block (reuses an empty paragraph already there). */
function exitBlock(tr, state, depth, removeFrom, removeTo) {
  const $from = state.selection.$from;
  let after = $from.after(depth);
  if (removeFrom != null) {
    tr.delete(removeFrom, removeTo);
    after -= removeTo - removeFrom;
  }
  const next = tr.doc.resolve(after).nodeAfter;
  if (!(next?.isTextblock && next.content.size === 0)) {
    tr.insert(after, state.schema.nodes.paragraph.create());
  }
  tr.setSelection(TextSelection.create(tr.doc, after + 1));
  return tr.scrollIntoView();
}

const classes = (attrs) =>
  `se-media se-media--${pickVariant(attrs.side, MEDIA_SIDES)} se-media--${pickVariant(attrs.size, MEDIA_SIZES)}`;

/** Reads the side/size back from the class list, so the HTML stays free of extra attributes. */
function fromClasses(el, prefix, allowed) {
  for (const name of allowed) if (el.classList.contains(`${prefix}${name}`)) return name;
  return allowed[0];
}

/**
 * Image beside text (a "media object"): the image is set through the dialog, the text is normal
 * editable content (headings, paragraphs, lists…).
 * <div class="se-media se-media--left se-media--md">
 *   <figure class="se-media__image"><img src alt loading="lazy"></figure>
 *   <div class="se-media__body"><h3>…</h3><p>…</p><ul>…</ul></div>
 * </div>
 * The image sits on the left by default; on narrow screens it stacks above the text.
 */
export const Media = Node.create({
  name: 'media',
  group: 'block',
  content: 'block+',
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      src: { default: '', rendered: false },
      alt: { default: '', rendered: false },
      side: { default: 'left', rendered: false },
      size: { default: 'md', rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div.se-media',
        priority: 1000,
        // Direct children only, so a media block nested in the body never lends its image or body to this one.
        // Without a body element the whole block is read as content rather than failing to load.
        contentElement: (el) => el.querySelector(':scope > .se-media__body') ?? el,
        getAttrs: (el) => {
          const img = el.querySelector(':scope > .se-media__image img');
          return {
            src: safeUrl(img?.getAttribute('src')),
            alt: (img?.getAttribute('alt') ?? '').trim(),
            side: fromClasses(el, 'se-media--', MEDIA_SIDES),
            size: fromClasses(el, 'se-media--', MEDIA_SIZES),
          };
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const src = safeUrl(node.attrs.src);
    const spec = ['div', mergeAttributes(HTMLAttributes, { class: classes(node.attrs) })];
    if (src) {
      spec.push(['figure', { class: 'se-media__image' }, ['img', { src, alt: node.attrs.alt ?? '', loading: 'lazy' }]]);
    }
    spec.push(['div', { class: 'se-media__body' }, 0]);
    return spec;
  },

  addCommands() {
    return {
      /** Puts the cursor on a text line after the block the cursor is in (Ctrl/Cmd + Enter). */
      exitMedia:
        () =>
        ({ state, tr, dispatch }) => {
          const depth = mediaDepth(state.selection.$from);
          if (!depth) return false;
          if (dispatch) dispatch(exitBlock(tr, state, depth));
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Enter': ({ editor }) => editor.commands.exitMedia(),
      // Enter on an empty last line of the block leaves it (like leaving a list).
      Enter: ({ editor }) => {
        const { state } = editor;
        const { selection } = state;
        if (!selection.empty) return false;
        const { $from } = selection;
        if ($from.parent.type.name !== 'paragraph' || $from.parent.content.size !== 0) return false;
        const depth = $from.depth - 1;
        if (depth < 1 || $from.node(depth).type.name !== 'media') return false;
        const media = $from.node(depth);
        const index = $from.index(depth);
        if (index < 1) return false; // keep at least the first line
        for (let i = index + 1; i < media.childCount; i++) {
          const sibling = media.child(i);
          if (sibling.type.name !== 'paragraph' || sibling.content.size !== 0) return false;
        }
        // Drop this empty line and any empty lines that follow it, then continue after the block.
        return editor.commands.command(({ tr, dispatch }) => {
          if (dispatch) dispatch(exitBlock(tr, state, depth, $from.before(), $from.end(depth)));
          return true;
        });
      },
    };
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('div');

      const figure = document.createElement('figure');
      figure.className = 'se-media__image';
      figure.contentEditable = 'false';
      const img = document.createElement('img');
      img.draggable = false;
      figure.appendChild(img);

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'se-node__edit';
      button.addEventListener('mousedown', (e) => e.preventDefault());
      button.addEventListener('click', () => {
        const pos = typeof getPos === 'function' ? getPos() : null;
        if (pos == null) return;
        editor.storage.smooth?.openDialog?.('media', node.attrs, pos);
      });
      figure.appendChild(button);

      // Edit text and visibility: read now, and again after setOptions() (the 'smooth:ui' meta). Hidden in
      // read-only mode and when no dialog can open.
      const refresh = () => {
        const bridge = editor.storage.smooth;
        button.textContent = bridge?.labels?.edit ?? '';
        button.hidden = !editor.isEditable || !bridge?.canOpenDialog?.('media');
      };
      refresh();
      const onTransaction = ({ transaction }) => {
        if (transaction.getMeta('smooth:ui')) refresh();
      };
      editor.on('transaction', onTransaction);

      const body = document.createElement('div');
      body.className = 'se-media__body';
      dom.append(figure, body);

      const apply = (n) => {
        dom.className = classes(n.attrs);
        const src = safeUrl(n.attrs.src);
        figure.classList.toggle('is-empty', !src);
        if (src) {
          img.hidden = false;
          img.setAttribute('src', src);
          img.setAttribute('alt', n.attrs.alt ?? '');
        } else {
          img.hidden = true;
          img.removeAttribute('src');
        }
      };
      apply(node);

      return {
        dom,
        contentDOM: body,
        update: (updated) => {
          if (updated.type !== node.type) return false;
          node = updated;
          apply(updated);
          return true;
        },
        stopEvent: (event) => figure.contains(event.target),
        ignoreMutation: (m) => figure.contains(m.target) || (m.target === dom && m.type === 'attributes'),
        destroy: () => editor.off('transaction', onTransaction),
      };
    };
  },
});

export const mediaDialog = {
  defaults: () => ({ src: '', alt: '', side: 'left', size: 'md' }),
  clean: (attrs) => ({
    src: safeUrl(attrs.src),
    alt: String(attrs.alt ?? '').trim(),
    side: pickVariant(attrs.side, MEDIA_SIDES),
    size: pickVariant(attrs.size, MEDIA_SIZES),
  }),
  /** Content of a freshly inserted block: an empty heading; Enter continues with paragraphs and lists. */
  content: () => [{ type: 'heading', attrs: { level: 3 } }],
};

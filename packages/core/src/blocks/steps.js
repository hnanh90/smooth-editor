import { Node, mergeAttributes } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

/**
 * Numbered process steps:
 * <ol class="se-steps">
 *   <li class="se-step"><div class="se-step__title">Title</div><p>Body…</p></li>
 * </ol>
 * Enter at the end of a title moves to the body. Mod-Enter adds a step after the current one.
 */
export const StepTitle = Node.create({
  name: 'stepTitle',
  content: 'inline*',
  defining: true,
  parseHTML: () => [{ tag: 'div.se-step__title', priority: 1000 }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: 'se-step__title' }), 0],
});

export const Step = Node.create({
  name: 'step',
  content: 'stepTitle paragraph+',
  defining: true,
  parseHTML: () => [{ tag: 'li.se-step', priority: 1000 }],
  renderHTML: ({ HTMLAttributes }) => ['li', mergeAttributes(HTMLAttributes, { class: 'se-step' }), 0],
});

function findStep($pos) {
  for (let d = $pos.depth; d > 0; d--) {
    if ($pos.node(d).type.name === 'step') return d;
  }
  return -1;
}

function newStep(schema, title = '') {
  return schema.nodes.step.create(null, [
    schema.nodes.stepTitle.create(null, title ? schema.text(title) : null),
    schema.nodes.paragraph.create(),
  ]);
}

export const Steps = Node.create({
  name: 'steps',
  group: 'block',
  content: 'step+',
  defining: true,
  parseHTML: () => [{ tag: 'ol.se-steps', priority: 1000 }],
  renderHTML: ({ HTMLAttributes }) => ['ol', mergeAttributes(HTMLAttributes, { class: 'se-steps' }), 0],

  addCommands() {
    return {
      insertSteps:
        (count = 3) =>
        ({ state, dispatch, tr }) => {
          const steps = state.schema.nodes.steps.create(
            null,
            Array.from({ length: Math.max(1, count) }, () => newStep(state.schema)),
          );
          if (dispatch) {
            const from = tr.selection.from;
            tr.replaceSelectionWith(steps);
            // Put the cursor in the first title.
            const pos = tr.mapping.map(from, -1);
            const $found = tr.doc.resolve(Math.min(pos + 3, tr.doc.content.size));
            tr.setSelection(TextSelection.near($found)).scrollIntoView();
          }
          return true;
        },
      addStep:
        () =>
        ({ state, dispatch, tr }) => {
          const depth = findStep(state.selection.$from);
          if (depth < 0) return false;
          if (dispatch) {
            const after = state.selection.$from.after(depth);
            tr.insert(after, newStep(state.schema));
            tr.setSelection(TextSelection.create(tr.doc, after + 2)).scrollIntoView();
          }
          return true;
        },
      removeStep:
        () =>
        ({ state, dispatch, tr }) => {
          const $from = state.selection.$from;
          const depth = findStep($from);
          if (depth < 0) return false;
          if (dispatch) {
            const list = $from.node(depth - 1);
            if (list.childCount === 1) {
              // Last step: remove the whole list.
              tr.delete($from.before(depth - 1), $from.after(depth - 1));
            } else {
              tr.delete($from.before(depth), $from.after(depth));
            }
            tr.scrollIntoView();
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Enter': () => this.editor.commands.addStep(),
    };
  },
});

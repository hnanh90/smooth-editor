import { DOMSerializer } from '@tiptap/pm/model';
import { formatLabel } from '../format.js';

/**
 * Node view for atom blocks that are edited through the dialog (image grid, slider, …):
 * shows the real output HTML, plus an "Edit" button and a hint when the block is empty.
 * `hintKey` is the label of the empty hint; its `{0}` is filled with the Edit label.
 */
export function dialogNodeView(hintKey) {
  return ({ node, editor, getPos, extension }) => {
    const wrap = document.createElement('div');
    wrap.className = 'se-node';
    wrap.contentEditable = 'false';

    const body = document.createElement('div');
    body.className = 'se-node__body';
    wrap.appendChild(body);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'se-node__edit';
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', () => {
      const pos = typeof getPos === 'function' ? getPos() : null;
      if (pos == null) return;
      editor.storage.smooth?.openDialog?.(extension.name, node.attrs, pos);
    });
    wrap.appendChild(button);

    /** The empty hint element while the block has no items, else null. */
    let empty = null;
    const hint = () => {
      const labels = editor.storage.smooth?.labels;
      return formatLabel(labels?.[hintKey], labels?.edit);
    };

    // The Edit text, the hint and the button visibility are read when the view renders, and again after
    // setOptions() (the editor dispatches a transaction with the 'smooth:ui' meta). The button is hidden in
    // read-only mode and when no dialog can open.
    const refresh = () => {
      const bridge = editor.storage.smooth;
      button.textContent = bridge?.labels?.edit ?? '';
      button.hidden = !editor.isEditable || !bridge?.canOpenDialog?.(extension.name);
      if (empty) empty.textContent = hint();
    };
    const onTransaction = ({ transaction }) => {
      if (transaction.getMeta('smooth:ui')) refresh();
    };
    editor.on('transaction', onTransaction);

    const render = (n) => {
      body.replaceChildren();
      empty = null;
      const items = n.attrs.items ?? [];
      if (!items.length) {
        empty = document.createElement('div');
        empty.className = 'se-node__empty';
        empty.textContent = hint();
        body.appendChild(empty);
        return;
      }
      const spec = n.type.spec.toDOM(n);
      body.appendChild(DOMSerializer.renderSpec(document, spec).dom);
    };
    render(node);
    refresh();

    return {
      dom: wrap,
      update: (updated) => {
        if (updated.type !== node.type) return false;
        node = updated;
        render(updated);
        return true;
      },
      selectNode: () => wrap.classList.add('is-selected'),
      deselectNode: () => wrap.classList.remove('is-selected'),
      stopEvent: (event) => event.target === button,
      ignoreMutation: () => true,
      destroy: () => editor.off('transaction', onTransaction),
    };
  };
}

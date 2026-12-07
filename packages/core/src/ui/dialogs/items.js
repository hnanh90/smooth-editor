// The images list shared by the image grid and slider dialogs:
//   div.se-field > span(images) + div.se-items > div.se-item* + div.se-upload > button(addImage) [+ Upload]
// A row: thumbnail, URL / alt text / caption fields, and move up / move down / remove buttons.
// Moving swaps DOM nodes instead of rebuilding them, so focus and typed values stay.

import { safeUrl } from '../../util.js';
import { el, iconButton, textButton, thumb } from './fields.js';
import { emptyItem } from './state.js';

/**
 * Builds the images list for `items` (each { src, alt, caption }; the objects are edited in place).
 * Returns { element, uploadSlot, items(), append(item), dropBlank() }.
 *   uploadSlot   the div.se-upload; the dialog appends its Upload button there
 *   items()      the rows' items in display order
 *   append(item) adds a row at the end
 *   dropBlank()  removes the rows whose URL is blank
 */
export function createItems(bind, items) {
  const element = el('div', { class: 'se-field' });
  const list = el('div', { class: 'se-items' });
  const uploadSlot = el('div', { class: 'se-upload' });
  const rows = [];

  const updateButtons = () => {
    rows.forEach((row, i) => {
      row.up.disabled = i === 0;
      row.down.disabled = i === rows.length - 1;
    });
  };

  const input = (scope, type, key, value, onInput) => {
    const node = el('input', { type });
    scope.attr(node, 'placeholder', key);
    scope.attr(node, 'aria-label', key);
    node.value = value;
    node.addEventListener('input', () => onInput(node.value));
    return node;
  };

  /** Swaps `row` with its neighbour. The neighbour moves, so the pressed button stays in the document and keeps focus. */
  const move = (row, delta) => {
    const i = rows.indexOf(row);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= rows.length) return;
    const other = rows[j];
    if (delta < 0) row.node.after(other.node);
    else row.node.before(other.node);
    rows[i] = other;
    rows[j] = row;
    updateButtons();
    // At the end of the list the pressed button is now disabled: move focus to the other direction.
    const pressed = delta < 0 ? row.up : row.down;
    if (pressed.disabled && document.activeElement === pressed) (delta < 0 ? row.down : row.up).focus();
  };

  const remove = (row) => {
    const i = rows.indexOf(row);
    if (i < 0) return;
    const hadFocus = row.node.contains(document.activeElement);
    row.scope.clear();
    row.node.remove();
    rows.splice(i, 1);
    updateButtons();
    // Keep focus inside the dialog: the next row's remove button, else the previous one's, else Add.
    if (hadFocus) {
      const next = rows[i] ?? rows[i - 1];
      (next ? next.remove : add).focus();
    }
  };

  const makeRow = (item) => {
    const scope = bind.scope();
    const node = el('div', { class: 'se-item' });
    let preview = thumb(safeUrl(item.src));
    const fields = el('div', { class: 'se-item__fields' });
    const src = input(scope, 'url', 'imageUrl', item.src, (v) => {
      item.src = v;
      const next = thumb(safeUrl(v));
      preview.replaceWith(next);
      preview = next;
    });
    fields.append(
      src,
      input(scope, 'text', 'altText', item.alt, (v) => (item.alt = v)),
      input(scope, 'text', 'caption', item.caption, (v) => (item.caption = v)),
    );
    const row = { item, node, scope, src };
    row.up = iconButton(scope, 'up', 'moveUp', null, () => move(row, -1));
    row.down = iconButton(scope, 'down', 'moveDown', null, () => move(row, 1));
    row.remove = iconButton(scope, 'x', 'remove', 'se-btn--danger', () => remove(row));
    const actions = el('div', { class: 'se-item__actions' });
    actions.append(row.up, row.down, row.remove);
    node.append(preview, fields, actions);
    return row;
  };

  const append = (item) => {
    const row = makeRow(item);
    rows.push(row);
    list.append(row.node);
    updateButtons();
    return row;
  };

  const add = textButton(bind, 'addImage', null, () => append(emptyItem()).src.focus());
  uploadSlot.append(add);
  element.append(bind.text(el('span'), 'images'), list, uploadSlot);
  for (const item of items) append(item);

  return {
    element,
    uploadSlot,
    items: () => rows.map((r) => r.item),
    append: (item) => {
      append(item);
    },
    dropBlank() {
      for (const row of rows.filter((r) => String(r.item.src ?? '').trim() === '')) remove(row);
    },
  };
}

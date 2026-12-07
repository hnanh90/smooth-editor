// The toolbar: descriptors, rendering ('builtin' mode), event wiring and state sync (both modes).
// Hosts that render their own markup (adopt mode) use the same data-se-* attributes; test/toolbar.test.js checks
// that every rendered item matches its descriptor.
// DOM is built with createElement, textContent and setAttribute only.

import { activeStates } from '../commands.js';
import { variantLabel } from '../labels.js';
import { CALLOUT_VARIANTS } from '../enums.js';
import { icon } from './icons.js';

/**
 * Toolbar groups, in order. Item fields:
 *   cmd | dialog | select   what it does (data-se-cmd / data-se-dialog / a <select data-se-cmd>)
 *   arg, active, when       data-se-arg, data-se-active, data-se-when
 *   label                   label key: title (and aria-label, unless titleOnly), or the text of a context button
 *   icon, text, tag         content: an icon (plus a <span> with the label when `span`), plain text, or text in <tag>
 *   block                   only shown when this block is shown
 *   ctx, titleLabel         context button (class se-ctx, text label), with an optional title (a label key)
 * A group with `when` starts hidden; a group with `block` is left out when that block is not shown.
 */
export const TOOLBAR = Object.freeze([
  {
    items: [
      { cmd: 'undo', label: 'undo', icon: 'undo' },
      { cmd: 'redo', label: 'redo', icon: 'redo' },
    ],
  },
  {
    items: [
      { cmd: 'paragraph', label: 'paragraph', text: '¶' },
      { cmd: 'heading', arg: '2', active: 'h2', label: 'heading2', text: 'H2' },
      { cmd: 'heading', arg: '3', active: 'h3', label: 'heading3', text: 'H3' },
      { cmd: 'heading', arg: '4', active: 'h4', label: 'heading4', text: 'H4' },
    ],
  },
  {
    items: [
      { cmd: 'bold', active: 'bold', label: 'bold', tag: 'b', text: 'B' },
      { cmd: 'italic', active: 'italic', label: 'italic', tag: 'i', text: 'I' },
      { cmd: 'underline', active: 'underline', label: 'underline', tag: 'u', text: 'U' },
      { cmd: 'strike', active: 'strike', label: 'strike', tag: 's', text: 'S' },
      { cmd: 'code', active: 'code', label: 'code', tag: 'code', text: '</>' },
      { dialog: 'link', active: 'link', label: 'link', icon: 'link' },
      { cmd: 'unlink', when: 'link', label: 'unlink', icon: 'unlink' },
      { cmd: 'clear', label: 'clearFormatting', icon: 'clear' },
    ],
  },
  {
    items: [
      { cmd: 'bulletList', active: 'bulletList', label: 'bulletList', icon: 'bulletList' },
      { cmd: 'orderedList', active: 'orderedList', label: 'orderedList', icon: 'orderedList' },
      { cmd: 'blockquote', active: 'blockquote', label: 'quote', icon: 'quote' },
      { cmd: 'hr', label: 'divider', icon: 'divider' },
    ],
  },
  {
    items: [
      { dialog: 'badge', active: 'badge', label: 'badge', icon: 'badge', span: true, titleOnly: true, block: 'badge' },
      { select: 'callout', label: 'callout', block: 'callout' },
      { cmd: 'steps', active: 'steps', label: 'steps', icon: 'steps', span: true, titleOnly: true, block: 'steps' },
      { dialog: 'imageGrid', active: 'imageGrid', label: 'imageGrid', icon: 'imageGrid', span: true, titleOnly: true, block: 'imageGrid' },
      { dialog: 'slider', active: 'slider', label: 'slider', icon: 'slider', span: true, titleOnly: true, block: 'slider' },
      { dialog: 'media', active: 'media', label: 'media', icon: 'media', span: true, titleOnly: true, block: 'media' },
      { dialog: 'table', active: 'table', label: 'table', icon: 'table', span: true, titleOnly: true, block: 'table' },
    ],
  },
  {
    when: 'steps',
    block: 'steps',
    items: [
      { cmd: 'addStep', label: 'addStep', ctx: true, titleLabel: 'shortcutCtrlEnter' },
      { cmd: 'removeStep', label: 'removeStep', ctx: true },
    ],
  },
  {
    when: 'media',
    block: 'media',
    items: [{ cmd: 'exitMedia', label: 'exitMedia', ctx: true, titleLabel: 'shortcutCtrlEnter' }],
  },
  {
    when: 'table',
    block: 'table',
    items: [
      { cmd: 'addRow', label: 'addRow', ctx: true },
      { cmd: 'addColumn', label: 'addColumn', ctx: true },
      { cmd: 'deleteRow', label: 'deleteRow', ctx: true },
      { cmd: 'deleteColumn', label: 'deleteColumn', ctx: true },
      { cmd: 'headerRow', label: 'headerRow', ctx: true },
      { cmd: 'deleteTable', label: 'deleteTable', ctx: true },
    ],
  },
]);

function element(tag, attrs = {}, text) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) if (value != null) el.setAttribute(name, value);
  if (text != null) el.textContent = text;
  return el;
}

function renderSelect(item, labels) {
  const label = labels[item.label];
  const select = element('select', { 'data-se-cmd': item.select, title: label, 'aria-label': label });
  select.append(element('option', { value: 'none' }, labels.calloutNone));
  for (const v of CALLOUT_VARIANTS) select.append(element('option', { value: v }, variantLabel(labels, v)));
  return select;
}

function renderButton(item, labels) {
  const label = labels[item.label];
  const button = element('button', {
    type: 'button',
    class: item.ctx ? 'se-ctx' : null,
    'data-se-cmd': item.cmd,
    'data-se-dialog': item.dialog,
    'data-se-arg': item.arg,
    'data-se-active': item.active,
    'data-se-when': item.when,
    title: item.ctx ? (item.titleLabel ? labels[item.titleLabel] : null) : label,
    'aria-label': item.ctx || item.titleOnly ? null : label,
  });
  if (item.ctx) button.textContent = label;
  else if (item.icon) button.append(icon(item.icon));
  if (item.span) button.append(element('span', {}, label));
  if (item.tag) button.append(element(item.tag, {}, item.text));
  else if (item.text != null) button.textContent = item.text;
  return button;
}

/**
 * Fills the toolbar element `el` ('builtin' mode). Items of blocks not in `blocks` are left out, and dialog
 * items for which `canOpenDialog(type)` is false. Listeners are bound once with bindToolbar(), so calling
 * this again (new labels or blocks) needs no re-binding.
 */
export function renderToolbar(el, { labels, blocks, readOnly, canOpenDialog }) {
  el.className = 'se-toolbar';
  el.setAttribute('role', 'toolbar');
  el.setAttribute('aria-label', labels.toolbar);
  el.hidden = !!readOnly;
  const groups = [];
  for (const group of TOOLBAR) {
    if (group.block && !blocks.has(group.block)) continue;
    const items = group.items.filter(
      (item) => (!item.block || blocks.has(item.block)) && (!item.dialog || canOpenDialog(item.dialog)),
    );
    if (!items.length) continue;
    const div = element('div', { class: 'se-toolbar__group', 'data-se-when': group.when });
    if (group.when) div.hidden = true;
    for (const item of items) div.append(item.select ? renderSelect(item, labels) : renderButton(item, labels));
    groups.push(div);
  }
  el.replaceChildren(...groups);
}

/** Wires clicks and <select> changes of a toolbar element. Returns a function that removes the listeners. */
export function bindToolbar(el, { run, openDialog }) {
  // Keep the editor selection when clicking toolbar buttons.
  const onMouseDown = (e) => {
    if (e.target.closest?.('button[data-se-cmd], button[data-se-dialog]')) e.preventDefault();
  };
  const onClick = (e) => {
    const btn = e.target.closest?.('button[data-se-cmd], button[data-se-dialog]');
    if (!btn || !el.contains(btn) || btn.disabled) return;
    if (btn.dataset.seDialog) openDialog(btn.dataset.seDialog);
    else run(btn.dataset.seCmd, btn.dataset.seArg);
  };
  const onChange = (e) => {
    const sel = e.target.closest?.('select[data-se-cmd]');
    if (!sel || !el.contains(sel)) return;
    run(sel.dataset.seCmd, sel.value);
    if (sel.dataset.seReset != null) sel.selectedIndex = 0;
  };
  el.addEventListener('mousedown', onMouseDown);
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  return () => {
    el.removeEventListener('mousedown', onMouseDown);
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
}

/** Updates active states, context groups and the callout <select> from the editor's selection. */
export function syncToolbar(el, editor) {
  const states = activeStates(editor);
  for (const item of el.querySelectorAll('[data-se-active]')) {
    const on = !!states[item.dataset.seActive];
    item.classList.toggle('is-active', on);
    item.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  for (const item of el.querySelectorAll('[data-se-when]')) {
    item.hidden = !states[item.dataset.seWhen];
  }
  const callout = el.querySelector('select[data-se-cmd="callout"]');
  if (callout) callout.value = states.callout ? editor.getAttributes('callout').variant ?? 'info' : 'none';
}

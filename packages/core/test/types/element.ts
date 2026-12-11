// <smooth-editor>: the tag typing (through the ./element entry), properties, methods and typed events.
import '@hnanh90/smooth-editor/element';
import { defineSmoothEditor, type SmoothEditorChangeEvent, type SmoothEditorElement } from '@hnanh90/smooth-editor';

const el = document.createElement('smooth-editor');
const typed: SmoothEditorElement = el;
const found: SmoothEditorElement | null = document.querySelector('smooth-editor');
void typed;
void found;

// Events: input and change are CustomEvent<{ html }>; others keep the DOM types.
el.addEventListener('input', (e) => {
  const html: string = e.detail.html;
  void html;
});
el.addEventListener('change', function (e) {
  const self: SmoothEditorElement = this;
  const html: string = e.detail.html;
  void self;
  void html;
});
el.addEventListener('focusout', (e) => {
  const next: EventTarget | null = e.relatedTarget;
  void next;
});
el.addEventListener('something-else', (e) => {
  const event: Event = e;
  void event;
});
const onInput = (e: SmoothEditorChangeEvent): void => void e.detail.html;
el.addEventListener('input', onInput, { passive: true });
el.removeEventListener('input', onInput);

const plain = new Event('input');
// @ts-expect-error a plain Event has no detail
void plain.detail.html;

// Reflected attributes.
el.name = 'body';
el.defaultValue = '<p>Default</p>';
el.outputMode = 'inline';
el.outputMode = null;
const mode: string | null = el.outputMode;
el.blocks = ['badge', 'table'];
el.blocks = 'badge table';
const blocks: string | null = el.blocks;
el.placeholder = 'Write…';
el.locale = 'vi-VN';
el.readOnly = true;
el.disabled = false;
el.minHeight = 320;
el.minHeight = '20rem';
el.changeDelay = 0;
const delay: string | null = el.changeDelay;
void [mode, blocks, delay];
// @ts-expect-error an unknown block
el.blocks = ['nope'];
// @ts-expect-error output-mode is 'classes' or 'inline'
el.outputMode = 'html';

// JS properties.
el.value = '<p>Hello</p>';
el.value = null;
const value: string = el.value;
el.theme = { accent: '#000' };
el.labels = { save: 'Lưu' };
el.uploadImage = async (file) => `/uploads/${file.name}`;
el.requireAltText = false;
el.maxUploadBytes = 5 * 1024 * 1024;
el.dialogContainer = document.body;
const form: HTMLFormElement | null = el.form;
void [value, form];
// @ts-expect-error the value is HTML, not a number
el.value = 1;
// @ts-expect-error form is read-only
el.form = null;
// @ts-expect-error an unknown label key
el.labels = { nope: 'x' };

// Methods.
el.focus({ preventScroll: true });
const ran: boolean = el.run('bold');
const opened: boolean = el.openDialog('media');
void [ran, opened];
// @ts-expect-error an unknown command
el.run('nope');
// @ts-expect-error an unknown dialog type
el.openDialog('nope');

// The constructor.
const Ctor = defineSmoothEditor();
if (Ctor) {
  const fresh: SmoothEditorElement = new Ctor();
  const associated: true = Ctor.formAssociated;
  const observed: readonly string[] = Ctor.observedAttributes;
  void [fresh, associated, observed];
}

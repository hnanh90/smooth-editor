// <smooth-editor> in Angular forms through SmoothEditorValueAccessor: a reactive form and a template-driven ngModel.
// The page text is English, as in the other samples; every editor UI text comes from the core locales.
import { Component, CUSTOM_ELEMENTS_SCHEMA, computed, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import type { SmoothEditorChangeEvent } from '@hnanh90/smooth-editor';
import { SmoothEditorValueAccessor } from './smooth-editor-value-accessor';
import { mockUpload, type UploadMode } from './upload';

type Lang = 'en' | 'vi';

const PLACEHOLDER: Record<Lang, string> = { en: 'Start writing…', vi: 'Bắt đầu viết…' };

// The same partial theme as the other samples.
const THEMES = {
  default: null,
  coffee: {
    text: '#2b1d14',
    muted: '#6b5a4e',
    border: '#e4d8cb',
    accent: '#8a4b20',
    radius: '6px',
    font: "Georgia, 'Times New Roman', serif",
    variants: {
      info: { bg: '#f1e9df', fg: '#5a3a1e', border: '#e0cfbb' },
      success: { bg: '#e7efe1', fg: '#2c4a34', border: '#c8d9bd' },
    },
  },
};

@Component({
  selector: 'app-root',
  imports: [FormsModule, JsonPipe, ReactiveFormsModule, SmoothEditorValueAccessor],
  // <smooth-editor> is not an Angular component: the schema lets the template use it and bind its properties.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './app.html',
})
export class App {
  protected readonly lang = signal<Lang>('en');
  protected readonly themeName = signal<keyof typeof THEMES>('default');
  protected readonly uploadMode = signal<UploadMode>('mock');
  protected readonly readOnly = signal(false);

  protected readonly placeholder = computed(() => PLACEHOLDER[this.lang()]);
  protected readonly theme = computed(() => THEMES[this.themeName()]);
  protected readonly upload = computed(() => mockUpload(this.uploadMode()));

  // --- Reactive form ---

  protected readonly form = new FormGroup({
    title: new FormControl('A short note', { nonNullable: true }),
    body: new FormControl('<h2>A note</h2><p>Edit me: the form value follows after the change delay (300 ms).</p>', {
      nonNullable: true,
    }),
    // updateOn 'blur': the value reaches the control when focus leaves the editor.
    summary: new FormControl('<p>Updated on blur.</p>', { nonNullable: true, updateOn: 'blur' }),
  });

  protected readonly controls = [
    ['body', this.form.controls.body],
    ['summary', this.form.controls.summary],
  ] as const;

  protected readonly saved = signal('');

  protected draftSaved(e: SmoothEditorChangeEvent): void {
    this.saved.set(`Draft saved at ${new Date().toLocaleTimeString()} (${e.detail.html.length} characters)`);
  }

  protected toggleBody(): void {
    const body = this.form.controls.body;
    if (body.disabled) body.enable();
    else body.disable();
  }

  protected setBody(): void {
    this.form.controls.body.setValue('<p>Set by <strong>setValue()</strong>: no input event, the control stays pristine.</p>');
  }

  // --- Template-driven: [(ngModel)] with a signal ---

  protected readonly notes = signal('<p>Bound with <code>[(ngModel)]</code>.</p>');
}

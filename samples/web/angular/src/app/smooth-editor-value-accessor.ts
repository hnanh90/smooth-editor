// smooth-editor-value-accessor.ts: ControlValueAccessor for <smooth-editor> (formControl, formControlName, ngModel).
import { Directive, ElementRef, forwardRef, inject } from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { SmoothEditorChangeEvent, SmoothEditorElement } from '@hnanh90/smooth-editor';

@Directive({
  selector: 'smooth-editor[formControlName],smooth-editor[formControl],smooth-editor[ngModel]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SmoothEditorValueAccessor), multi: true }],
  host: { '(input)': 'onInput($event)', '(focusout)': 'onFocusOut($event)' },
})
export class SmoothEditorValueAccessor implements ControlValueAccessor {
  private readonly el: SmoothEditorElement = inject(ElementRef).nativeElement;
  private onChange: (html: string) => void = () => {};
  private onTouched: () => void = () => {};

  /** Fires no event; the HTML the element last reported changes nothing, so the cursor stays. */
  writeValue(value: string | null): void {
    this.el.value = value ?? '';
  }

  registerOnChange(fn: (html: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  /** Disabled: read-only and left out of a posted form, like a disabled <input>. */
  setDisabledState(disabled: boolean): void {
    this.el.disabled = disabled;
  }

  /** The element's own `input`, after change-delay (the target check skips inner events if it registered late). */
  onInput(e: Event): void {
    if (e.target === this.el) this.onChange((e as SmoothEditorChangeEvent).detail.html);
  }

  /** The host never gets `blur`: focus leaving it (to the page or a dialog) marks the control touched. */
  onFocusOut(e: FocusEvent): void {
    if (!this.el.contains(e.relatedTarget as Node | null)) this.onTouched();
  }
}

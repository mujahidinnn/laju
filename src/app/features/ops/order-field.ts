import { Component, ElementRef, afterRenderEffect, computed, effect, inject, input, signal } from '@angular/core';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { I18nService } from '../../core/services/i18n.service';

/** Label + projected control + validation message in both languages. The projected control must use `[id]="forId"`. */
@Component({
  selector: 'app-fld',
  template: `
    <label class="label" [for]="forId()">{{ label() }}@if (required()) { <span aria-hidden="true"> *</span> }</label>
    <ng-content />
    @if (msg(); as m) { <p class="err" role="alert" [id]="forId() + '-err'">{{ m }}</p> }
    @else if (hint()) { <p class="mt-1 text-xs text-muted" [id]="forId() + '-hint'">{{ hint() }}</p> }
  `,
})
export class OrderField {
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly label = input.required<string>();
  readonly forId = input.required<string>();
  readonly control = input.required<AbstractControl>();
  readonly hint = input('');
  readonly unit = input('');
  readonly required = input(true);
  private readonly tick = signal(0);

  protected readonly msg = computed(() => {
    this.tick();
    const c = this.control();
    return c.touched && c.errors ? this.text(c.errors) : null;
  });

  constructor() {
    effect((onCleanup) => {
      const sub = this.control().events.subscribe(() => this.tick.update((t) => t + 1));
      onCleanup(() => sub.unsubscribe());
    });
    afterRenderEffect(() => {
      const bad = !!this.msg();
      const el = this.host.nativeElement.querySelector<HTMLElement>('#' + CSS.escape(this.forId()));
      if (!el) return;
      el.setAttribute('aria-invalid', String(bad));
      if (bad) el.setAttribute('aria-describedby', this.forId() + '-err');
      else if (this.hint()) el.setAttribute('aria-describedby', this.forId() + '-hint');
      else el.removeAttribute('aria-describedby');
    });
  }

  private text(e: ValidationErrors): string {
    const x = this.i18n.x.bind(this.i18n);
    const u = this.unit() ? ' ' + this.unit() : '';
    if (e['required']) return x('Wajib diisi.', 'This field is required.');
    if (e['phone']) return x('Nomor ponsel tidak valid. Contoh: 081234567890 atau +6281234567890.', 'Invalid mobile number. Example: 081234567890 or +6281234567890.');
    if (e['range']) return x(`Isi antara ${this.i18n.dec(e['range'].min)} dan ${this.i18n.dec(e['range'].max)}${u}.`, `Enter a value between ${this.i18n.dec(e['range'].min)} and ${this.i18n.dec(e['range'].max)}${u}.`);
    if (e['min']) return x(`Minimal ${this.i18n.num(e['min'].min)}${u}.`, `Minimum is ${this.i18n.num(e['min'].min)}${u}.`);
    if (e['minlength']) return x(`Minimal ${e['minlength'].requiredLength} karakter.`, `At least ${e['minlength'].requiredLength} characters.`);
    return x('Isian tidak valid.', 'Invalid value.');
  }
}

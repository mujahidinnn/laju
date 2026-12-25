import { Component, computed, inject, input, model } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { Icon } from './icon';

@Component({
  selector: 'app-pager',
  imports: [Icon],
  host: { class: 'flex flex-wrap items-center justify-between gap-3 px-1 py-3 text-sm' },
  template: `
    <p class="text-muted" aria-live="polite">{{ range() }}</p>
    <nav class="flex items-center gap-1" [attr.aria-label]="i18n.x('Halaman', 'Pages')">
      <button type="button" class="btn-ghost btn-sm" [disabled]="page() <= 1" [attr.aria-label]="i18n.x('Sebelumnya', 'Previous')" (click)="page.set(page() - 1)"><app-icon name="chevron-left" [size]="16" /></button>
      <span class="px-2 font-bold tabular-nums">{{ page() }} / {{ pages() }}</span>
      <button type="button" class="btn-ghost btn-sm" [disabled]="page() >= pages()" [attr.aria-label]="i18n.x('Berikutnya', 'Next')" (click)="page.set(page() + 1)"><app-icon name="chevron-right" [size]="16" /></button>
    </nav>
  `,
})
export class Pager {
  protected readonly i18n = inject(I18nService);
  readonly total = input.required<number>();
  readonly pageSize = input(15);
  readonly page = model(1);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly range = computed(() => {
    const t = this.total();
    if (!t) return this.i18n.x('Tidak ada data', 'No data');
    const from = (Math.min(this.page(), this.pages()) - 1) * this.pageSize() + 1;
    const to = Math.min(t, from + this.pageSize() - 1);
    return this.i18n.x(`${from}–${to} dari ${this.i18n.num(t)}`, `${from}–${to} of ${this.i18n.num(t)}`);
  });
}

import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { Icon } from './icon';

@Component({
  selector: 'app-toasts',
  imports: [Icon],
  host: { class: 'pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6 no-print' },
  template: `
    @for (t of toasts.toasts(); track t.id) {
      <div class="pointer-events-auto flex max-w-md items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-semibold shadow-card" role="status">
        <app-icon [name]="t.tone === 'bad' ? 'circle-alert' : t.tone === 'info' ? 'info' : 'circle-check'" [size]="18" [class]="t.tone === 'bad' ? 'text-bad' : t.tone === 'info' ? 'text-info' : 'text-ok'" />
        <span>{{ t.text }}</span>
      </div>
    }
  `,
})
export class Toasts {
  protected readonly toasts = inject(ToastService);
}

import { Component, inject } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { PwaService } from '../../core/services/pwa.service';
import { Icon } from './icon';

@Component({
  selector: 'app-pwa-banner',
  imports: [Icon],
  host: { class: 'no-print' },
  template: `
    @if (!pwa.online()) {
      <p class="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-warn-soft px-3 py-1.5 text-center text-xs font-bold text-warn" role="status"><app-icon name="wifi-off" [size]="14" />{{ i18n.x('Offline: peta mungkin tidak termuat, data tetap tersimpan di perangkat.', 'Offline: map tiles may not load, data stays on this device.') }}</p>
    }
    @if (pwa.updateReady()) {
      <div class="fixed inset-x-3 bottom-20 z-[65] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-[0_12px_40px_rgb(var(--shadow)/0.18)] sm:inset-x-auto sm:bottom-5 sm:end-5 sm:mx-0" role="status">
        <app-icon name="sparkles" [size]="20" class="text-accent-ink" />
        <p class="flex-1 text-sm font-semibold">{{ i18n.x('Versi baru Laju tersedia.', 'A new version of Laju is available.') }}</p>
        <button type="button" class="btn-primary btn-sm" (click)="pwa.reload()">{{ i18n.x('Muat ulang', 'Reload') }}</button>
      </div>
    } @else if (pwa.canInstall()) {
      <div class="fixed inset-x-3 bottom-20 z-[65] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-[0_12px_40px_rgb(var(--shadow)/0.18)] sm:inset-x-auto sm:bottom-5 sm:end-5 sm:mx-0">
        <app-icon name="smartphone" [size]="20" class="text-brand" />
        <p class="flex-1 text-sm"><strong>{{ i18n.x('Pasang Laju', 'Install Laju') }}</strong><br /><span class="text-muted">{{ i18n.x('Buka seperti aplikasi, bisa offline.', 'Opens like an app and works offline.') }}</span></p>
        <button type="button" class="btn-primary btn-sm" (click)="pwa.install()">{{ i18n.x('Pasang', 'Install') }}</button>
        <button type="button" class="btn-ghost btn-sm px-2" [attr.aria-label]="i18n.x('Tutup', 'Dismiss')" (click)="pwa.dismissInstall()"><app-icon name="x" [size]="14" /></button>
      </div>
    }
  `,
})
export class PwaBanner {
  protected readonly pwa = inject(PwaService);
  protected readonly i18n = inject(I18nService);
}

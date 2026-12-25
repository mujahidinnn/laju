import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { SessionService } from '../../core/services/session.service';
import { Icon } from '../../shared/components/icon';
import { Logo } from '../../shared/components/logo';
import { LangSwitch, ThemeToggle } from '../../shared/components/prefs';

@Component({
  selector: 'app-public-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Logo, LangSwitch, ThemeToggle],
  template: `
    <button type="button" class="btn-primary sr-only z-[80] focus:not-sr-only focus:fixed focus:start-2 focus:top-2" (click)="main.focus()">{{ i18n.x('Lompat ke konten', 'Skip to content') }}</button>
    <header class="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur no-print">
      <div class="page flex min-h-16 items-center gap-3">
        <a routerLink="/" class="flex items-center gap-2 rounded-lg" [attr.aria-label]="'Laju, ' + i18n.x('beranda', 'home')">
          <app-logo [size]="32" /><span class="text-xl font-extrabold tracking-tight">Laju</span>
        </a>
        <nav class="ms-4 hidden items-center gap-1 md:flex" [attr.aria-label]="i18n.x('Utama', 'Main')">
          @for (l of links(); track l.to) {
            <a [routerLink]="l.to" routerLinkActive="bg-brand-soft text-brand" [routerLinkActiveOptions]="{ exact: true }" class="rounded-lg px-3 py-2 text-sm font-bold text-muted hover:text-ink">{{ l.label }}</a>
          }
        </nav>
        <div class="ms-auto flex items-center gap-2">
          <app-lang-switch />
          <app-theme-toggle />
          @switch (session.role()) {
            @case ('ops') { <a routerLink="/ops/dashboard" class="btn-primary btn-sm hidden sm:inline-flex"><app-icon name="layout-dashboard" [size]="15" />{{ i18n.x('Konsol', 'Console') }}</a> }
            @case ('courier') { <a routerLink="/kurir/tugas" class="btn-primary btn-sm hidden sm:inline-flex"><app-icon name="bike" [size]="15" />{{ i18n.x('Aplikasi kurir', 'Courier app') }}</a> }
            @default { <a routerLink="/masuk" class="btn-primary btn-sm hidden sm:inline-flex"><app-icon name="log-in" [size]="15" />{{ i18n.x('Coba demo', 'Try the demo') }}</a> }
          }
        </div>
      </div>
      <nav class="page flex gap-1 overflow-x-auto pb-2 md:hidden" [attr.aria-label]="i18n.x('Utama (ponsel)', 'Main (mobile)')">
        @for (l of links(); track l.to) {
          <a [routerLink]="l.to" routerLinkActive="bg-brand-soft text-brand" [routerLinkActiveOptions]="{ exact: true }" class="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-bold text-muted">{{ l.label }}</a>
        }
        <a routerLink="/masuk" class="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-bold text-accent">{{ i18n.x('Coba demo', 'Try the demo') }}</a>
      </nav>
    </header>
    <main #main tabindex="-1" class="min-h-[70vh] outline-none"><router-outlet /></main>
    <footer class="mt-16 border-t border-line bg-surface no-print">
      <div class="page grid gap-8 py-10 sm:grid-cols-3">
        <div>
          <p class="flex items-center gap-2 text-lg font-extrabold"><app-logo [size]="26" />Laju</p>
          <p class="mt-3 max-w-xs text-sm text-muted">{{ i18n.x('Platform logistik pengiriman paket antarkota. Ini prototipe untuk portofolio: semua pesanan, kurir, dan paket adalah data fiktif.', 'Intercity parcel logistics platform. A portfolio prototype: every order, courier and parcel is fictional.') }}</p>
        </div>
        <nav [attr.aria-label]="i18n.x('Tautan', 'Links')">
          <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ i18n.x('Layanan', 'Services') }}</p>
          <ul class="mt-3 space-y-2 text-sm font-semibold">
            <li><a routerLink="/lacak" class="hover:underline">{{ i18n.x('Lacak paket', 'Track a parcel') }}</a></li>
            <li><a routerLink="/tarif" class="hover:underline">{{ i18n.x('Cek tarif', 'Check rates') }}</a></li>
            <li><a routerLink="/jangkauan" class="hover:underline">{{ i18n.x('Jangkauan & hub', 'Coverage & hubs') }}</a></li>
          </ul>
        </nav>
        <nav [attr.aria-label]="i18n.x('Demo', 'Demo')">
          <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ i18n.x('Coba demo', 'Try the demo') }}</p>
          <ul class="mt-3 space-y-2 text-sm font-semibold">
            <li><a routerLink="/masuk" [queryParams]="{ untuk: 'ops' }" class="hover:underline">{{ i18n.x('Konsol operator', 'Operator console') }}</a></li>
            <li><a routerLink="/masuk" [queryParams]="{ untuk: 'courier' }" class="hover:underline">{{ i18n.x('Aplikasi kurir', 'Courier app') }}</a></li>
          </ul>
        </nav>
      </div>
      <p class="page border-t border-line py-4 text-xs text-muted">© 2026 Laju (demo). {{ i18n.x('Peta © OpenStreetMap. Nama dan nomor telepon fiktif.', 'Map © OpenStreetMap. Names and phone numbers are fictional.') }}</p>
    </footer>
  `,
})
export class PublicShell {
  protected readonly i18n = inject(I18nService);
  protected readonly session = inject(SessionService);
  protected readonly links = () => [
    { to: '/', label: this.i18n.x('Beranda', 'Home') },
    { to: '/lacak', label: this.i18n.x('Lacak paket', 'Track') },
    { to: '/tarif', label: this.i18n.x('Cek tarif', 'Rates') },
    { to: '/jangkauan', label: this.i18n.x('Jangkauan', 'Coverage') },
  ];
}

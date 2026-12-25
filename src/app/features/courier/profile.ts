import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { shiftOf } from '../../core/domain/simulation';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { PwaService } from '../../core/services/pwa.service';
import { SessionService } from '../../core/services/session.service';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { Icon } from '../../shared/components/icon';
import { LangSwitch, ThemeToggle } from '../../shared/components/prefs';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-profile',
  imports: [RouterLink, Icon, Avatar, LangSwitch, ThemeToggle],
  template: `
    @if (me(); as c) {
      <h1 class="text-2xl">{{ i18n.x('Profil kurir', 'Courier profile') }}</h1>

      <section class="card card-pad mt-3" [attr.aria-label]="i18n.x('Data kurir', 'Courier details')">
        <div class="flex items-center gap-3">
          <app-avatar [name]="c.name" [hue]="c.hue" [size]="56" />
          <div class="min-w-0">
            <p class="truncate text-lg font-extrabold">{{ c.name }}</p>
            <p class="mono text-xs text-muted">{{ c.id }}</p>
            <p class="flex items-center gap-1 text-sm font-bold"><app-icon name="star" [size]="14" />{{ i18n.dec(c.rating) }} <span class="font-normal text-muted">{{ i18n.x('rating', 'rating') }}</span></p>
          </div>
        </div>
        <dl class="mt-4 divide-y divide-line text-sm">
          @for (row of rows(); track row.k) {
            <div class="flex justify-between gap-4 py-2"><dt class="text-muted">{{ row.k }}</dt><dd class="text-end font-semibold">{{ row.v }}</dd></div>
          }
        </dl>
      </section>

      <section class="card card-pad mt-3" aria-labelledby="pref-h">
        <h2 id="pref-h" class="text-base">{{ i18n.x('Preferensi', 'Preferences') }}</h2>
        <div class="mt-3 flex items-center justify-between gap-3"><span class="text-sm font-semibold">{{ i18n.x('Bahasa', 'Language') }}</span><app-lang-switch /></div>
        <div class="mt-3 flex items-center justify-between gap-3"><span class="text-sm font-semibold">{{ i18n.x('Tema: ', 'Theme: ') }}{{ theme.theme() === 'dark' ? i18n.x('gelap', 'dark') : i18n.x('terang', 'light') }}</span><app-theme-toggle /></div>
      </section>

      <section class="card card-pad mt-3" aria-labelledby="app-h">
        <h2 id="app-h" class="text-base">{{ i18n.x('Aplikasi', 'App') }}</h2>
        <p class="mt-2 flex items-center gap-2 text-sm" role="status">
          <app-icon [name]="pwa.online() ? 'check-check' : 'wifi-off'" [size]="16" />
          {{ pwa.online() ? i18n.x('Terhubung. Semua data tersimpan di perangkat ini.', 'Online. All data is stored on this device.') : i18n.x('Offline. Aplikasi tetap jalan karena datanya lokal.', 'Offline. The app keeps working because its data is local.') }}
        </p>
        @if (pwa.canInstall()) {
          <button type="button" class="btn-primary mt-3 w-full" (click)="pwa.install()"><app-icon name="download" [size]="16" />{{ i18n.x('Pasang aplikasi', 'Install app') }}</button>
        } @else if (pwa.installed()) {
          <p class="mt-2 text-sm text-muted">{{ i18n.x('Aplikasi sudah terpasang.', 'The app is installed.') }}</p>
        }
        <a routerLink="/" class="btn-ghost mt-3 w-full"><app-icon name="globe" [size]="16" />{{ i18n.x('Buka situs publik', 'Open the public site') }}</a>
        <button type="button" class="btn-danger mt-3 w-full" (click)="signOut()"><app-icon name="log-out" [size]="16" />{{ i18n.x('Keluar', 'Sign out') }}</button>
      </section>
    }
  `,
})
export default class Profile {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly pwa = inject(PwaService);
  protected readonly theme = inject(ThemeService);
  private readonly store = inject(WorldStore);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  protected readonly me = computed(() => this.store.courier(this.session.courierId()));
  protected readonly rows = computed(() => {
    const c = this.me();
    if (!c) return [];
    const v = this.store.vehicle(c.vehicleId);
    const [from, to] = shiftOf(c);
    const hh = (h: number) => `${String(h).padStart(2, '0')}.00`;
    return [
      { k: this.i18n.x('Hub', 'Hub'), v: this.labels.hub(c.hub) },
      { k: this.i18n.x('Telepon', 'Phone'), v: c.phone },
      { k: this.i18n.x('Kendaraan', 'Vehicle'), v: v ? `${this.labels.vehicleKind(v.kind)} · ${v.model}` : '-' },
      { k: this.i18n.x('Plat', 'Plate'), v: v?.plate ?? '-' },
      { k: this.i18n.x('Kapasitas', 'Capacity'), v: v ? this.i18n.kg(v.capacityKg) : '-' },
      { k: this.i18n.x('Jam shift', 'Shift hours'), v: `${hh(from)} – ${hh(to)} WIB` },
      { k: this.i18n.x('Total terkirim', 'Total delivered'), v: this.i18n.num(c.deliveredTotal) },
    ];
  });

  protected signOut(): void {
    this.session.logout();
    this.router.navigateByUrl('/');
  }
}

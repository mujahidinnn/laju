import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { SessionService } from '../../core/services/session.service';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { IconName } from '../../shared/icon-data';
import { Logo } from '../../shared/components/logo';
import { LangSwitch, ThemeToggle } from '../../shared/components/prefs';
import { SimControls } from '../../shared/components/sim-controls';

interface NavItem {
  to: string;
  icon: IconName;
  label: string;
  badge?: number;
}

@Component({
  selector: 'app-ops-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Logo, LangSwitch, ThemeToggle, SimControls],
  template: `
    <button type="button" class="btn-primary sr-only z-[80] focus:not-sr-only focus:fixed focus:start-2 focus:top-2" (click)="main.focus()">{{ i18n.x('Lompat ke konten', 'Skip to content') }}</button>
    <div class="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside class="no-print hidden bg-side text-white lg:block">
        <div class="sticky top-0 flex h-screen flex-col">
          <a routerLink="/ops/dashboard" class="flex h-16 items-center gap-2 border-b border-white/10 px-5">
            <app-logo [size]="30" /><span class="text-lg font-semibold tracking-tight">Laju.</span><span class="ms-1 rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold">Ops</span>
          </a>
          <nav class="flex-1 space-y-0.5 overflow-y-auto p-3" [attr.aria-label]="i18n.x('Navigasi operator', 'Operator navigation')">
            @for (n of items(); track n.to) {
              <a [routerLink]="n.to" routerLinkActive="!bg-accent !text-accent-on" class="flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-white/75 hover:bg-white/10 hover:text-white">
                <app-icon [name]="n.icon" [size]="18" /><span class="flex-1">{{ n.label }}</span>
                @if (n.badge) { <span class="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-side">{{ n.badge }}</span> }
              </a>
            }
          </nav>
          <div class="space-y-2 border-t border-white/10 p-3">
            <a routerLink="/" class="flex items-center gap-3 rounded-full px-4 py-2 text-sm font-medium text-white/75 hover:bg-white/10 hover:text-white"><app-icon name="globe" [size]="18" />{{ i18n.x('Situs publik', 'Public site') }}</a>
            <button type="button" class="flex w-full items-center gap-3 rounded-full px-4 py-2 text-sm font-medium text-white/75 hover:bg-white/10 hover:text-white" (click)="logout()"><app-icon name="log-out" [size]="18" />{{ i18n.x('Keluar', 'Sign out') }}</button>
          </div>
        </div>
      </aside>

      <div class="min-w-0">
        <header class="no-print sticky top-0 z-40 border-b border-line bg-surface">
          <div class="flex min-h-16 items-center gap-3 px-4 sm:px-6">
            <a routerLink="/ops/dashboard" class="flex items-center gap-2 lg:hidden" aria-label="Laju"><app-logo [size]="28" /></a>
            <app-sim-controls class="ms-auto" />
            <app-lang-switch />
            <app-theme-toggle />
            <button type="button" class="btn-ghost btn-sm lg:hidden" [attr.aria-label]="i18n.x('Keluar', 'Sign out')" (click)="logout()"><app-icon name="log-out" [size]="16" /></button>
          </div>
          <nav class="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden" [attr.aria-label]="i18n.x('Navigasi operator (ponsel)', 'Operator navigation (mobile)')">
            @for (n of items(); track n.to) {
              <a [routerLink]="n.to" routerLinkActive="!bg-brand !text-brand-on" class="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium text-muted">
                <app-icon [name]="n.icon" [size]="15" />{{ n.label }}@if (n.badge) { <span class="rounded-full bg-accent px-1.5 text-[11px] font-bold text-accent-on">{{ n.badge }}</span> }
              </a>
            }
          </nav>
        </header>
        <main #main tabindex="-1" class="px-4 py-5 outline-none sm:px-6 sm:py-6"><router-outlet /></main>
      </div>
    </div>
  `,
})
export class OpsShell {
  protected readonly i18n = inject(I18nService);
  private readonly store = inject(WorldStore);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  protected readonly items = computed<NavItem[]>(() => {
    const x = this.i18n.x.bind(this.i18n);
    return [
      { to: '/ops/dashboard', icon: 'layout-dashboard', label: 'Dashboard' },
      { to: '/ops/pesanan', icon: 'package', label: x('Pesanan', 'Orders'), badge: this.store.exceptions().length },
      { to: '/ops/dispatch', icon: 'route', label: 'Dispatch', badge: this.store.pickupQueue().length + this.store.deliveryQueue().length },
      { to: '/ops/peta', icon: 'map', label: x('Peta langsung', 'Live map') },
      { to: '/ops/linehaul', icon: 'truck', label: 'Linehaul' },
      { to: '/ops/kurir', icon: 'users', label: x('Kurir', 'Couriers') },
      { to: '/ops/armada', icon: 'container', label: x('Armada', 'Fleet') },
      { to: '/ops/cod', icon: 'banknote', label: 'COD' },
      { to: '/ops/laporan', icon: 'chart-column', label: x('Laporan', 'Reports') },
      { to: '/ops/pengaturan', icon: 'settings', label: x('Pengaturan', 'Settings') },
    ];
  });

  protected logout(): void {
    this.session.logout();
    this.router.navigateByUrl('/');
  }
}

import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { loadOf } from '../../core/domain/dispatch';
import { SessionService } from '../../core/services/session.service';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { Icon } from '../../shared/components/icon';
import { LangSwitch, ThemeToggle } from '../../shared/components/prefs';

@Component({
  selector: 'app-courier-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Avatar, LangSwitch, ThemeToggle],
  template: `
    <button type="button" class="btn-primary sr-only z-[80] focus:not-sr-only focus:fixed focus:start-2 focus:top-2" (click)="main.focus()">{{ i18n.x('Lompat ke konten', 'Skip to content') }}</button>
    <div class="mx-auto flex min-h-screen max-w-md flex-col bg-canvas sm:my-0 sm:border-x sm:border-line">
      <header class="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
        <div class="flex items-center gap-3 px-4 py-3">
          @if (me(); as c) {
            <app-avatar [name]="c.name" [hue]="c.hue" [size]="38" />
            <div class="min-w-0 flex-1 leading-tight">
              <p class="truncate font-extrabold">{{ c.name }}</p>
              <p class="text-xs text-muted">{{ c.id }} · {{ labels.hub(c.hub) }}</p>
            </div>
          }
          <app-lang-switch />
          <app-theme-toggle />
        </div>
      </header>
      <main #main tabindex="-1" class="flex-1 px-4 pb-28 pt-4 outline-none"><router-outlet /></main>
      <nav class="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]" [attr.aria-label]="i18n.x('Navigasi kurir', 'Courier navigation')">
        <ul class="grid grid-cols-3">
          @for (n of items(); track n.to) {
            <li>
              <a [routerLink]="n.to" routerLinkActive="text-brand" #rla="routerLinkActive" [attr.aria-current]="rla.isActive ? 'page' : null" class="relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold text-muted">
                <app-icon [name]="n.icon" [size]="22" />{{ n.label }}
                @if (n.badge) { <span class="absolute end-[28%] top-1.5 rounded-full bg-accent px-1.5 text-[10px] font-extrabold text-accent-on">{{ n.badge }}</span> }
              </a>
            </li>
          }
        </ul>
      </nav>
    </div>
  `,
})
export class CourierShell {
  protected readonly i18n = inject(I18nService);
  private readonly session = inject(SessionService);
  private readonly store = inject(WorldStore);
  protected readonly labels = inject(Labels);
  protected readonly me = computed(() => this.store.courier(this.session.courierId()));
  private readonly open = computed(() => {
    const c = this.me();
    if (!c) return 0;
    const l = loadOf(this.store.world(), c.id);
    return l.pickups.length + l.deliveries.length + l.carried.length;
  });
  protected readonly items = computed(() => [
    { to: '/kurir/tugas', icon: 'package' as const, label: this.i18n.x('Tugas', 'Tasks'), badge: this.open() },
    { to: '/kurir/ringkasan', icon: 'chart-column' as const, label: this.i18n.x('Ringkasan', 'Summary'), badge: 0 },
    { to: '/kurir/profil', icon: 'user' as const, label: this.i18n.x('Profil', 'Profile'), badge: 0 },
  ]);

}

import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HUBS } from '../../core/data/hubs';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { SessionService } from '../../core/services/session.service';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { PageBanner } from '../../shared/components/page-banner';
import { Icon } from '../../shared/components/icon';

@Component({
  selector: 'app-login',
  imports: [PageBanner, Icon, Avatar],
  template: `
        <app-page-banner photo="warehouse-yellow" titleId="page-title" [title]="i18n.x('Coba Laju sebagai…', 'Try Laju as…')" [text]="i18n.x('Tanpa kata sandi. Ini demo: pilih peran, lalu semua yang kamu lakukan langsung tampak di peran lain (misalnya bukti serah terima dari kurir muncul di halaman lacak).', 'No password. It is a demo: pick a role, and everything you do shows up for the other roles (for example a proof of delivery from the courier appears on the tracking page).')" position="center 40%" />
    <section class="page py-8 sm:py-10">

      <div class="mt-8 grid gap-5 lg:grid-cols-2">
        <article class="card card-pad" [class.ring-2]="untuk() === 'ops'" [class.ring-accent]="untuk() === 'ops'">
          <span class="grid h-11 w-11 place-items-center rounded-2xl bg-brand text-brand-on"><app-icon name="layout-dashboard" [size]="22" /></span>
          <h2 class="mt-4 text-xl">{{ i18n.x('Operator dispatch', 'Dispatch operator') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ i18n.x('Buat pesanan, tugaskan kurir lewat drag-drop, pantau peta langsung, tangani paket gagal antar, setor COD, baca laporan.', 'Create orders, assign couriers by drag and drop, watch the live map, handle failed deliveries, settle COD, read reports.') }}</p>
          <button type="button" class="btn-primary mt-5 w-full sm:w-auto" (click)="asOps()"><app-icon name="log-in" [size]="16" />{{ i18n.x('Masuk sebagai operator', 'Sign in as operator') }}</button>
        </article>

        <article class="card card-pad" [class.ring-2]="untuk() === 'courier'" [class.ring-accent]="untuk() === 'courier'">
          <span class="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-accent-on"><app-icon name="bike" [size]="22" /></span>
          <h2 class="mt-4 text-xl">{{ i18n.x('Kurir', 'Courier') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ i18n.x('Aplikasi ponsel untuk kurir: tugas hari ini, mulai perjalanan, tanda tangan penerima, foto bukti, COD, dan pelaporan gagal antar.', 'A mobile app for couriers: today’s tasks, start a trip, recipient signature, photo proof, COD and failed delivery reports.') }}</p>
          <label class="label mt-5" for="courier">{{ i18n.x('Pilih kurir', 'Choose a courier') }}</label>
          <select id="courier" class="field" [value]="picked()" (change)="picked.set($any($event.target).value)">
            @for (g of groups(); track g.hub) {
              <optgroup [label]="g.hub">
                @for (c of g.couriers; track c.id) { <option [value]="c.id">{{ c.name }} · {{ c.id }}</option> }
              </optgroup>
            }
          </select>
          @if (selected(); as c) {
            <p class="mt-3 flex items-center gap-2 text-sm text-muted"><app-avatar [name]="c.name" [hue]="c.hue" [size]="28" />{{ labels.vehicleKind(store.vehicle(c.vehicleId)?.kind ?? 'motor') }} · {{ store.vehicle(c.vehicleId)?.plate }}</p>
          }
          <button type="button" class="btn-accent mt-4 w-full sm:w-auto" (click)="asCourier()"><app-icon name="log-in" [size]="16" />{{ i18n.x('Masuk sebagai kurir', 'Sign in as courier') }}</button>
        </article>
      </div>
    </section>
  `,
})
export default class Login {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  readonly untuk = input<string>();
  readonly lanjut = input<string>();
  protected readonly picked = signal(this.session.courierId() ?? '');
  protected readonly groups = computed(() => HUBS.map((h) => ({ hub: h.city, couriers: this.store.couriers().filter((c) => c.hub === h.id) })).filter((g) => g.couriers.length));
  protected readonly selected = computed(() => this.store.courier(this.picked() || this.store.couriers()[0]?.id));

  protected asOps(): void {
    this.session.loginOps();
    this.go('/ops/dashboard', 'ops');
  }

  protected asCourier(): void {
    const id = this.picked() || this.store.couriers()[0].id;
    this.session.loginCourier(id);
    this.go('/kurir/tugas', 'courier');
  }

  private go(fallback: string, role: string): void {
    const next = this.lanjut();
    this.router.navigateByUrl(next && next.startsWith(`/${role === 'ops' ? 'ops' : 'kurir'}`) ? next : fallback);
  }
}

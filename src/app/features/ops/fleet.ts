import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUBS } from '../../core/data/hubs';
import { HubId, Vehicle, VehicleKind, VehicleStatus } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { Pager } from '../../shared/components/pager';
import { StatCard } from '../../shared/components/stat-card';
import { vehicleIcon } from './ops-ui';

type SortKey = 'plate' | 'kind' | 'capacity' | 'odometer' | 'service';
const KINDS: VehicleKind[] = ['motor', 'van', 'truck'];
const STATUSES: VehicleStatus[] = ['available', 'in-use', 'maintenance'];
const SERVICE_WARN_KM = 500;
const PAGE = 12;

@Component({
  selector: 'app-fleet',
  imports: [RouterLink, Icon, EmptyState, Pager, StatCard],
  host: { class: 'mx-auto block max-w-7xl' },
  template: `
    <header>
      <h1 class="text-2xl sm:text-3xl">{{ i18n.x('Armada', 'Fleet') }}</h1>
      <p class="mt-1 text-sm text-muted">{{ i18n.x('Motor, van, dan truk di 10 hub, lengkap dengan jadwal servis.', 'Motorbikes, vans and trucks across 10 hubs, with service schedules.') }}</p>
    </header>

    <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
      <app-stat [label]="i18n.x('Total kendaraan', 'Total vehicles')" [value]="store.vehicles().length" icon="container" />
      <app-stat [label]="i18n.x('Tersedia', 'Available')" [value]="count('available')" icon="circle-check" tone="ok" />
      <app-stat [label]="i18n.x('Dipakai', 'In use')" [value]="count('in-use')" icon="navigation" tone="info" />
      <app-stat [label]="i18n.x('Perawatan', 'Maintenance')" [value]="count('maintenance')" icon="wrench" tone="warn" />
      <app-stat [label]="i18n.x('Truk sewa', 'Rented trucks')" [value]="rented()" icon="truck" tone="accent" [hint]="i18n.x('Dibuat otomatis saat truk hub habis', 'Added automatically when a hub runs out of trucks')" />
    </div>

    <section class="card mt-4" [attr.aria-label]="i18n.x('Daftar kendaraan', 'Vehicle list')">
      <form class="grid gap-3 border-b border-line p-3 sm:grid-cols-2 lg:grid-cols-4" (submit)="$event.preventDefault()" role="search">
        <div><label class="label" for="f-q">{{ i18n.x('Cari plat', 'Search plate') }}</label><input id="f-q" type="search" class="field" [value]="q()" (input)="q.set($any($event.target).value); page.set(1)" placeholder="B 1234" /></div>
        <div>
          <label class="label" for="f-k">{{ i18n.x('Jenis', 'Kind') }}</label>
          <select id="f-k" class="field" [value]="kind()" (change)="kind.set($any($event.target).value); page.set(1)">
            <option value="">{{ i18n.x('Semua jenis', 'All kinds') }}</option>
            @for (k of kinds; track k) { <option [value]="k">{{ labels.vehicleKind(k) }}</option> }
          </select>
        </div>
        <div>
          <label class="label" for="f-h">Hub</label>
          <select id="f-h" class="field" [value]="hub()" (change)="hub.set($any($event.target).value); page.set(1)">
            <option value="">{{ i18n.x('Semua hub', 'All hubs') }}</option>
            @for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }
          </select>
        </div>
        <div>
          <label class="label" for="f-s">Status</label>
          <select id="f-s" class="field" [value]="status()" (change)="status.set($any($event.target).value); page.set(1)">
            <option value="">{{ i18n.x('Semua status', 'All statuses') }}</option>
            @for (s of statuses; track s) { <option [value]="s">{{ labels.vehicleStatus(s) }}</option> }
          </select>
        </div>
      </form>

      @if (rows().length) {
        <div class="relative overflow-x-auto">
          <table class="tbl">
            <caption class="sr-only">{{ i18n.x('Kendaraan', 'Vehicles') }}</caption>
            <thead>
              <tr>
                <th scope="col" [attr.aria-sort]="aria('plate')"><button type="button" class="inline-flex items-center gap-1 font-bold uppercase" (click)="sortBy('plate')">{{ i18n.x('Plat', 'Plate') }}<app-icon name="arrow-up-down" [size]="12" /></button></th>
                <th scope="col">Model</th>
                <th scope="col" [attr.aria-sort]="aria('kind')"><button type="button" class="inline-flex items-center gap-1 font-bold uppercase" (click)="sortBy('kind')">{{ i18n.x('Jenis', 'Kind') }}<app-icon name="arrow-up-down" [size]="12" /></button></th>
                <th scope="col" class="!text-end" [attr.aria-sort]="aria('capacity')"><button type="button" class="inline-flex items-center gap-1 font-bold uppercase" (click)="sortBy('capacity')">{{ i18n.x('Kapasitas', 'Capacity') }}<app-icon name="arrow-up-down" [size]="12" /></button></th>
                <th scope="col">Hub</th><th scope="col">Status</th>
                <th scope="col" class="!text-end" [attr.aria-sort]="aria('odometer')"><button type="button" class="inline-flex items-center gap-1 font-bold uppercase" (click)="sortBy('odometer')">{{ i18n.x('Odometer', 'Odometer') }}<app-icon name="arrow-up-down" [size]="12" /></button></th>
                <th scope="col" [attr.aria-sort]="aria('service')"><button type="button" class="inline-flex items-center gap-1 font-bold uppercase" (click)="sortBy('service')">{{ i18n.x('Servis berikut', 'Next service') }}<app-icon name="arrow-up-down" [size]="12" /></button></th>
                <th scope="col">{{ i18n.x('Dipakai oleh', 'Used by') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of paged(); track r.v.id) {
                <tr>
                  <td class="whitespace-nowrap font-bold"><span class="inline-flex items-center gap-1.5"><app-icon [name]="vIcon(r.v.kind)" [size]="14" class="text-muted" />{{ r.v.plate }}</span></td>
                  <td class="whitespace-nowrap">{{ r.v.model }}</td>
                  <td>{{ labels.vehicleKind(r.v.kind) }}</td>
                  <td class="text-end tabular-nums">{{ i18n.kg(r.v.capacityKg) }}</td>
                  <td>{{ labels.hub(r.v.hub) }}</td>
                  <td><span [class]="'chip-' + statusTone(r.v.status)">{{ labels.vehicleStatus(r.v.status) }}</span></td>
                  <td class="whitespace-nowrap text-end tabular-nums">{{ i18n.km(r.v.odometerKm) }}</td>
                  <td class="whitespace-nowrap">
                    <span class="tabular-nums">{{ i18n.km(r.v.serviceDueKm) }}</span>
                    @if (r.left < 0) { <span class="chip-bad ms-1.5"><app-icon name="triangle-alert" [size]="12" />{{ i18n.x('Lewat ', 'Overdue ') }}{{ i18n.km(-r.left) }}</span> }
                    @else if (r.left <= warnKm) { <span class="chip-warn ms-1.5"><app-icon name="wrench" [size]="12" />{{ i18n.x('Sisa ', '') }}{{ i18n.km(r.left) }}{{ i18n.x('', ' left') }}</span> }
                  </td>
                  <td class="whitespace-nowrap">
                    @if (r.user; as u) { @if (u.link) { <a [routerLink]="['/ops/linehaul']" class="mono font-bold text-brand hover:underline">{{ u.text }}</a> } @else { {{ u.text }} } } @else { <span class="text-muted">-</span> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [total]="rows().length" [pageSize]="pageSize" [(page)]="page" />
      } @else {
        <app-empty icon="container" [title]="i18n.x('Tidak ada kendaraan yang cocok', 'No vehicles match')" [hint]="i18n.x('Ubah atau kosongkan filter.', 'Change or clear the filters.')" />
      }
    </section>
  `,
})
export default class Fleet {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly hubs = HUBS;
  protected readonly kinds = KINDS;
  protected readonly statuses = STATUSES;
  protected readonly vIcon = vehicleIcon;
  protected readonly warnKm = SERVICE_WARN_KM;
  protected readonly pageSize = PAGE;

  protected readonly q = signal('');
  protected readonly kind = signal<VehicleKind | ''>('');
  protected readonly hub = signal<HubId | ''>('');
  protected readonly status = signal<VehicleStatus | ''>('');
  protected readonly sort = signal<{ key: SortKey; dir: 1 | -1 }>({ key: 'plate', dir: 1 });
  protected readonly page = signal(1);

  protected count = (s: VehicleStatus) => this.store.vehicles().filter((v) => v.status === s).length;
  protected readonly rented = computed(() => this.store.vehicles().filter((v) => v.model.startsWith('Truk sewa')).length);
  protected statusTone = (s: VehicleStatus) => ({ available: 'ok', 'in-use': 'info', maintenance: 'warn' })[s];

  protected sortBy(key: SortKey): void {
    this.sort.update((s) => ({ key, dir: s.key === key ? (-s.dir as 1 | -1) : 1 }));
  }
  protected aria(key: SortKey): 'ascending' | 'descending' | 'none' {
    const s = this.sort();
    return s.key === key ? (s.dir === 1 ? 'ascending' : 'descending') : 'none';
  }

  private user(v: Vehicle): { text: string; link: boolean } | null {
    if (v.kind === 'truck') {
      const m = this.store.manifests().find((x) => x.vehicleId === v.id && x.status !== 'arrived');
      return m ? { text: m.id, link: true } : null;
    }
    const c = this.store.couriers().find((x) => x.vehicleId === v.id);
    return c ? { text: c.name, link: false } : null;
  }

  protected readonly rows = computed(() => {
    const term = this.q().trim().toLowerCase();
    const { key, dir } = this.sort();
    const val = (r: { v: Vehicle; left: number }) => ({ plate: r.v.plate, kind: r.v.kind, capacity: r.v.capacityKg, odometer: r.v.odometerKm, service: r.left })[key];
    return this.store
      .vehicles()
      .filter((v) => (!this.kind() || v.kind === this.kind()) && (!this.hub() || v.hub === this.hub()) && (!this.status() || v.status === this.status()) && (!term || v.plate.toLowerCase().includes(term)))
      .map((v) => ({ v, left: v.serviceDueKm - v.odometerKm, user: this.user(v) }))
      .sort((a, b) => {
        const x = val(a);
        const y = val(b);
        return (typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)) * dir;
      });
  });
  protected readonly paged = computed(() => this.rows().slice((this.page() - 1) * PAGE, this.page() * PAGE));
}

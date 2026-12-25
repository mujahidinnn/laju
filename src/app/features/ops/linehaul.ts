import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { manifestWeight } from '../../core/domain/simulation';
import { Manifest, ManifestStatus } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { Modal } from '../../shared/components/modal';
import { Pager } from '../../shared/components/pager';
import { StatCard } from '../../shared/components/stat-card';
import { StatusChip } from '../../shared/components/status-chip';

const AIR_CAPACITY = 600;
const TABS: ManifestStatus[] = ['loading', 'departed', 'arrived'];

@Component({
  selector: 'app-linehaul',
  imports: [RouterLink, Icon, StatCard, EmptyState, Modal, Pager, StatusChip],
  host: { class: 'mx-auto block max-w-7xl' },
  template: `
    <header>
      <h1 class="text-2xl sm:text-3xl">Linehaul</h1>
      <p class="mt-1 text-sm text-muted">{{ i18n.x('Manifest antar-hub: pemuatan, keberangkatan, dan kedatangan.', 'Hub-to-hub manifests: loading, departure and arrival.') }}</p>
    </header>

    <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
      <app-stat [label]="i18n.x('Sedang dimuat', 'Loading')" [value]="count('loading')" icon="boxes" tone="info" />
      <app-stat [label]="i18n.x('Berangkat', 'Departed')" [value]="count('departed')" icon="truck" tone="accent" />
      <app-stat [label]="i18n.x('Tiba', 'Arrived')" [value]="count('arrived')" icon="check-check" tone="ok" />
      <app-stat [label]="i18n.x('Truk dipakai', 'Trucks in use')" [value]="trucksInUse()" icon="container" />
      <app-stat [label]="i18n.x('Paket di perjalanan', 'Parcels in transit')" [value]="i18n.num(inTransit())" icon="package" />
    </div>

    <section class="card mt-4">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3" role="group" [attr.aria-label]="i18n.x('Status manifest', 'Manifest status')">
        <div class="flex gap-1">
          @for (t of tabs; track t) {
            <button type="button" class="min-h-10 rounded-xl px-3.5 text-sm font-bold" [class]="tab() === t ? 'bg-brand text-brand-on' : 'text-muted hover:bg-sunken'" [attr.aria-pressed]="tab() === t" (click)="setTab(t)">{{ tabLabel(t) }} <span>({{ count(t) }})</span></button>
          }
        </div>
        <p class="text-xs text-muted">{{ i18n.x('Jam simulasi', 'Sim clock') }}: {{ i18n.dateTime(store.clock()) }}</p>
      </div>

      @if (rows().length) {
        <div class="relative overflow-x-auto">
          <table class="tbl">
            <caption class="sr-only">{{ tabLabel(tab()) }}</caption>
            <thead>
              <tr>
                <th scope="col">Manifest</th><th scope="col">{{ i18n.x('Rute', 'Route') }}</th><th scope="col">{{ i18n.x('Moda', 'Mode') }}</th><th scope="col">{{ i18n.x('Kendaraan', 'Vehicle') }}</th>
                <th scope="col" class="!text-end">{{ i18n.x('Paket', 'Parcels') }}</th><th scope="col">{{ i18n.x('Muatan', 'Load') }}</th><th scope="col">{{ timeHead() }}</th>
                @if (tab() === 'departed') { <th scope="col">{{ i18n.x('Progres', 'Progress') }}</th> }
                <th scope="col"><span class="sr-only">{{ i18n.x('Aksi', 'Actions') }}</span></th>
              </tr>
            </thead>
            <tbody>
              @for (r of paged(); track r.m.id) {
                <tr>
                  <td class="mono font-bold">{{ r.m.id }}</td>
                  <td class="whitespace-nowrap">{{ labels.hub(r.m.from) }} → {{ labels.hub(r.m.to) }}</td>
                  <td><span class="chip-neutral"><app-icon [name]="r.m.mode === 'air' ? 'plane' : 'truck'" [size]="12" />{{ labels.mode(r.m.mode) }}</span></td>
                  <td class="whitespace-nowrap">{{ r.plate }}</td>
                  <td class="text-end tabular-nums">{{ r.m.shipmentIds.length }}</td>
                  <td class="min-w-36">
                    <div class="h-2 overflow-hidden rounded-full bg-sunken" role="img" [attr.aria-label]="i18n.kg(r.kg) + ' / ' + i18n.kg(r.cap)"><span class="block h-full rounded-full" [style.width.%]="r.pct" [style.background]="r.pct > 90 ? 'rgb(var(--warn))' : 'rgb(var(--brand))'"></span></div>
                    <span class="text-xs text-muted tabular-nums">{{ i18n.kg(r.kg) }} / {{ i18n.kg(r.cap) }}</span>
                  </td>
                  <td class="whitespace-nowrap text-xs">{{ r.time }}</td>
                  @if (tab() === 'departed') {
                    <td class="min-w-32"><div class="h-2 overflow-hidden rounded-full bg-sunken" role="img" [attr.aria-label]="i18n.x('Perjalanan ', 'Trip ') + r.progress + '%'"><span class="block h-full rounded-full bg-accent" [style.width.%]="r.progress"></span></div><span class="text-xs text-muted tabular-nums">{{ r.progress }}%</span></td>
                  }
                  <td>
                    <div class="flex justify-end gap-1.5">
                      <button type="button" class="btn-ghost btn-sm" [attr.aria-label]="i18n.x('Paket ', 'Parcels ') + r.m.id" (click)="detail.set(r.m.id)"><app-icon name="list" [size]="14" />{{ i18n.x('Paket', 'Parcels') }}</button>
                      @if (r.m.status === 'loading') { <button type="button" class="btn-primary btn-sm" [attr.aria-label]="i18n.x('Berangkat sekarang ', 'Depart now ') + r.m.id" (click)="depart(r.m)"><app-icon name="play" [size]="14" />{{ i18n.x('Berangkat sekarang', 'Depart now') }}</button> }
                      @if (r.m.status === 'departed') { <button type="button" class="btn-accent btn-sm" [attr.aria-label]="i18n.x('Tandai tiba ', 'Mark arrived ') + r.m.id" (click)="arrive(r.m)"><app-icon name="check" [size]="14" />{{ i18n.x('Tandai tiba', 'Mark arrived') }}</button> }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [total]="rows().length" [pageSize]="12" [(page)]="page" />
      } @else {
        <app-empty icon="truck" [title]="i18n.x('Belum ada manifest di tab ini', 'No manifests in this tab')" [hint]="emptyHint()" />
      }
    </section>

    <app-modal [open]="!!detailM()" [title]="i18n.x('Paket di ' + (detailM()?.id ?? ''), 'Parcels on ' + (detailM()?.id ?? ''))" size="lg" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="detail.set(null)">
      @if (detailM(); as m) {
        <p class="mb-3 text-sm text-muted">{{ labels.hub(m.from) }} → {{ labels.hub(m.to) }} · {{ labels.mode(m.mode) }} · {{ i18n.plural(m.shipmentIds.length, 'paket', 'parcel', 'parcels') }}</p>
        @if (detailShipments().length) {
          <div class="relative overflow-x-auto">
            <table class="tbl">
              <caption class="sr-only">{{ i18n.x('Paket dalam manifest', 'Parcels in the manifest') }}</caption>
              <thead><tr><th scope="col">Resi</th><th scope="col">{{ i18n.x('Layanan', 'Service') }}</th><th scope="col" class="!text-end">{{ i18n.x('Berat', 'Weight') }}</th><th scope="col">Status</th></tr></thead>
              <tbody>
                @for (s of detailShipments(); track s.id) {
                  <tr>
                    <td><a [routerLink]="['/ops/pesanan', s.id]" class="mono font-bold text-brand hover:underline">{{ s.id }}</a></td>
                    <td>{{ labels.service(s.service) }}</td>
                    <td class="text-end tabular-nums">{{ i18n.kg(s.parcel.weightKg) }}</td>
                    <td><app-status-chip [status]="s.status" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <app-empty icon="package-open" [title]="i18n.x('Manifest masih kosong', 'This manifest is still empty')" [hint]="i18n.x('Paket dari hub asal akan dimuat otomatis setelah selesai diproses.', 'Parcels from the origin hub are loaded automatically once processed.')" />
        }
      }
    </app-modal>
  `,
})
export default class Linehaul {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly toast = inject(ToastService);
  protected readonly tabs = TABS;
  protected readonly tab = signal<ManifestStatus>('loading');
  protected readonly page = signal(1);
  protected readonly detail = signal<string | null>(null);

  protected readonly detailM = computed(() => this.store.manifest(this.detail()));
  protected readonly detailShipments = computed(() => (this.detailM()?.shipmentIds ?? []).map((id) => this.store.shipment(id)).filter((s) => !!s));

  protected count = (s: ManifestStatus) => this.store.manifests().filter((m) => m.status === s).length;
  protected readonly trucksInUse = computed(() => this.store.vehicles().filter((v) => v.kind === 'truck' && v.status === 'in-use').length);
  protected readonly inTransit = computed(() => this.store.manifests().filter((m) => m.status === 'departed').reduce((n, m) => n + m.shipmentIds.length, 0));

  protected tabLabel(t: ManifestStatus): string {
    return { loading: this.i18n.x('Dimuat', 'Loading'), departed: this.i18n.x('Berangkat', 'Departed'), arrived: this.i18n.x('Tiba', 'Arrived') }[t];
  }
  protected timeHead = () => ({ loading: this.i18n.x('Jadwal berangkat', 'Departs'), departed: 'ETA', arrived: this.i18n.x('Tiba pada', 'Arrived') })[this.tab()];
  protected emptyHint = () => ({ loading: this.i18n.x('Manifest baru dibuat otomatis saat paket selesai diproses di hub asal.', 'New manifests open automatically as parcels finish processing at the origin hub.'), departed: this.i18n.x('Tidak ada armada di perjalanan saat ini.', 'Nothing is on the road right now.'), arrived: this.i18n.x('Belum ada kedatangan.', 'No arrivals yet.') })[this.tab()];

  protected setTab(t: ManifestStatus): void {
    this.tab.set(t);
    this.page.set(1);
  }

  protected readonly rows = computed(() => {
    const w = this.store.world();
    const now = w.clock;
    const t = this.tab();
    const key = (m: Manifest) => (t === 'loading' ? m.departAt : t === 'departed' ? (m.arriveAt ?? 0) : (m.arrivedAt ?? 0));
    return w.manifests
      .filter((m) => m.status === t)
      .sort((a, b) => (t === 'arrived' ? key(b) - key(a) : key(a) - key(b)))
      .map((m) => {
        const v = w.vehicles.find((x) => x.id === m.vehicleId);
        const cap = m.mode === 'air' ? AIR_CAPACITY : (v?.capacityKg ?? 0);
        const kg = manifestWeight(w, m);
        const time = t === 'loading' ? `${this.i18n.time(m.departAt)} (${this.i18n.rel(m.departAt, now)})` : t === 'departed' ? `${this.i18n.time(m.arriveAt ?? now)} (${this.i18n.rel(m.arriveAt ?? now, now)})` : this.i18n.dateTime(m.arrivedAt ?? now);
        const progress = m.departedAt && m.arriveAt ? Math.round(Math.min(1, Math.max(0, (now - m.departedAt) / (m.arriveAt - m.departedAt))) * 100) : 0;
        return { m, plate: m.mode === 'air' ? this.i18n.x('Kargo udara', 'Air cargo') : (v?.plate ?? this.i18n.x('Belum ada truk', 'No truck yet')), cap, kg, pct: cap ? Math.min(100, (kg / cap) * 100) : 0, time, progress };
      });
  });
  protected readonly paged = computed(() => this.rows().slice((this.page() - 1) * 12, this.page() * 12));

  protected depart(m: Manifest): void {
    const x = this.i18n.x.bind(this.i18n);
    if (this.store.departManifest(m.id)) this.toast.show(x(`${m.id} berangkat`, `${m.id} departed`));
    else this.toast.show(!m.shipmentIds.length ? x('Manifest masih kosong, tidak bisa berangkat.', 'The manifest is empty and cannot depart.') : x('Belum ada truk yang ditugaskan ke manifest ini.', 'No truck is assigned to this manifest yet.'), 'bad');
  }

  protected arrive(m: Manifest): void {
    this.store.arriveManifest(m.id);
    this.toast.show(this.i18n.x(`${m.id} ditandai tiba di ${this.labels.hub(m.to)}`, `${m.id} marked arrived in ${this.labels.hub(m.to)}`));
  }
}

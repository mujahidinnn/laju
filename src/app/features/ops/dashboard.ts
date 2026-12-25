import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Courier, Shipment, ShipmentStatus, TrackingEvent } from '../../core/models/types';
import { DAY, dayStart } from '../../core/domain/ops';
import { isFinal } from '../../core/domain/status';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Datum, Donut, LineChart, Series } from '../../shared/components/charts';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { LajuMap, MapMarker } from '../../shared/components/laju-map';
import { StatCard } from '../../shared/components/stat-card';
import { IconName } from '../../shared/icon-data';
import { ToneName } from '../../shared/tone';
import { slaState } from './order-filter';

const GROUPS: { tone: ToneName; statuses: ShipmentStatus[]; id: string; en: string }[] = [
  { tone: 'muted', statuses: ['created', 'pickup-assigned'], id: 'Menunggu jemput', en: 'Awaiting pickup' },
  { tone: 'info', statuses: ['picked-up', 'at-origin-hub', 'at-destination-hub'], id: 'Di kurir atau hub', en: 'With courier or at hub' },
  { tone: 'brand', statuses: ['in-transit'], id: 'Antarkota', en: 'In transit' },
  { tone: 'warn', statuses: ['out-for-delivery'], id: 'Sedang diantar', en: 'Out for delivery' },
  { tone: 'ok', statuses: ['delivered'], id: 'Terkirim', en: 'Delivered' },
  { tone: 'bad', statuses: ['delivery-failed', 'returned'], id: 'Gagal atau kembali', en: 'Failed or returned' },
  { tone: 'accent', statuses: ['cancelled'], id: 'Dibatalkan', en: 'Cancelled' },
];

const COURIER_TONE: Record<Courier['status'], ToneName> = { offline: 'muted', idle: 'ok', enroute: 'brand', service: 'warn', break: 'muted' };

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, StatCard, LineChart, Donut, LajuMap, EmptyState, Icon],
  template: `
    <div class="mx-auto max-w-7xl space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="text-2xl sm:text-3xl">Dashboard</h1>
          <p class="mt-1 text-sm text-muted">{{ i18n.x('Kondisi operasional pada', 'Operations as of') }} <span class="font-bold text-ink">{{ i18n.dateTime(store.clock()) }}</span> · {{ i18n.x('jam simulasi', 'sim clock') }}</p>
        </div>
        <a routerLink="/ops/pesanan/baru" class="btn-accent"><app-icon name="plus" [size]="16" />{{ i18n.x('Pesanan baru', 'New order') }}</a>
      </header>

      <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" [attr.aria-label]="i18n.x('Indikator utama', 'Key indicators')">
        <app-stat [label]="i18n.x('Pesanan hari ini', 'Orders today')" [value]="i18n.num(kpi().today)" [hint]="i18n.x('Hari simulasi berjalan', 'Current sim day')" icon="package" />
        <app-stat [label]="i18n.x('Antarkota', 'In transit')" [value]="i18n.num(kpi().transit)" [hint]="i18n.x('Di truk atau pesawat', 'On truck or plane')" icon="truck" tone="info" />
        <app-stat [label]="i18n.x('Sedang diantar', 'Out for delivery')" [value]="i18n.num(kpi().ofd)" [hint]="i18n.x('Bersama kurir', 'With couriers')" icon="bike" tone="accent" />
        <a routerLink="/ops/dispatch" class="block rounded-2xl"><app-stat [label]="i18n.x('Antrean dispatch', 'Dispatch queue')" [value]="i18n.num(kpi().queue)" [hint]="i18n.x('Menunggu kurir. Buka dispatch', 'Waiting for a courier. Open dispatch')" icon="route" tone="warn" /></a>
        <a routerLink="/ops/pesanan" [queryParams]="{ status: 'delivery-failed' }" class="block rounded-2xl"><app-stat [label]="i18n.x('Gagal antar', 'Failed deliveries')" [value]="i18n.num(kpi().failed)" [hint]="i18n.x('Menunggu tindakan', 'Awaiting action')" icon="package-x" tone="bad" /></a>
        <app-stat [label]="i18n.x('Tepat waktu', 'On-time rate')" [value]="kpi().onTime === null ? '–' : kpi().onTime + '%'" [hint]="i18n.x('Terkirim sesuai SLA, 5 hari', 'Delivered within SLA, 5 days')" icon="badge-check" tone="ok" />
        <app-stat [label]="i18n.x('COD belum disetor', 'COD not deposited')" [value]="i18n.idr(kpi().cod)" [hint]="i18n.x('Dipegang kurir', 'Held by couriers')" icon="banknote" tone="warn" />
        <app-stat [label]="i18n.x('Kurir aktif', 'Active couriers')" [value]="kpi().active + ' / ' + store.couriers().length" [hint]="i18n.x('Tidak termasuk yang off', 'Excluding off duty')" icon="users" />
      </section>

      <div class="grid gap-4 lg:grid-cols-3">
        <section class="card card-pad lg:col-span-2" aria-labelledby="h-trend">
          <h2 id="h-trend" class="text-lg">{{ i18n.x('Pesanan per hari', 'Orders per day') }}</h2>
          <p class="mb-2 text-xs text-muted">{{ i18n.x('5 hari simulasi terakhir', 'Last 5 sim days') }}</p>
          <app-lines [labels]="trend().labels" [series]="trend().series" [label]="i18n.x('Pesanan per hari', 'Orders per day')" />
        </section>
        <section class="card card-pad" aria-labelledby="h-mix">
          <h2 id="h-mix" class="text-lg">{{ i18n.x('Komposisi status', 'Status mix') }}</h2>
          <p class="mb-3 text-xs text-muted">{{ i18n.x('Semua pesanan saat ini', 'All orders right now') }}</p>
          <app-donut [data]="mix()" [label]="i18n.x('Komposisi status', 'Status mix')" />
        </section>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <section class="card card-pad" aria-labelledby="h-attn">
          <div class="flex items-center justify-between gap-2">
            <h2 id="h-attn" class="text-lg">{{ i18n.x('Perlu perhatian', 'Needs attention') }}</h2>
            <span class="chip-neutral">{{ attention().length }}</span>
          </div>
          @if (attention().length) {
            <ul class="mt-3 divide-y divide-line">
              @for (a of attention(); track a.s.id) {
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <a [routerLink]="['/ops/pesanan', a.s.id]" class="mono font-bold text-brand underline-offset-2 hover:underline">{{ a.s.id }}</a>
                  <span class="min-w-0 flex-1 truncate text-sm text-muted">{{ labels.hub(a.s.sender.hub) }} → {{ labels.hub(a.s.receiver.hub) }}</span>
                  @if (a.kind === 'failed') { <span class="chip-bad">{{ i18n.x('Gagal antar', 'Delivery failed') }}</span> }
                  @else if (a.kind === 'late') { <span class="chip-bad">{{ i18n.x('Lewat SLA ', 'Past SLA ') }}{{ i18n.duration((store.clock() - a.s.slaAt) / 60000) }}</span> }
                  @else { <span class="chip-warn">{{ i18n.x('SLA ', 'SLA in ') }}{{ i18n.duration((a.s.slaAt - store.clock()) / 60000) }}{{ i18n.x(' lagi', '') }}</span> }
                </li>
              }
            </ul>
          } @else {
            <app-empty icon="circle-check" [title]="i18n.x('Semua aman', 'All clear')" [hint]="i18n.x('Tidak ada paket gagal antar atau mendekati batas SLA.', 'No failed deliveries or parcels close to their SLA.')" />
          }
        </section>

        <section class="card card-pad" aria-labelledby="h-feed">
          <h2 id="h-feed" class="text-lg">{{ i18n.x('Aktivitas terbaru', 'Latest activity') }}</h2>
          <ul class="mt-3 divide-y divide-line">
            @for (f of feed(); track f.s.id + f.e.at + f.e.status + $index) {
              <li class="flex items-start gap-3 py-2.5 text-sm">
                <span class="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sunken text-muted"><app-icon [name]="iconFor(f.e.status)" [size]="14" /></span>
                <div class="min-w-0 flex-1">
                  <p>{{ labels.event(f.e, f.s, 'ops') }}</p>
                  <p class="text-xs text-muted"><a [routerLink]="['/ops/pesanan', f.s.id]" class="mono font-bold text-brand hover:underline">{{ f.s.id }}</a> · {{ i18n.rel(f.e.at, store.clock()) }}</p>
                </div>
              </li>
            }
          </ul>
        </section>
      </div>

      <section class="card card-pad" aria-labelledby="h-map">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="h-map" class="text-lg">{{ i18n.x('Peta langsung', 'Live map') }}</h2>
          <a routerLink="/ops/peta" class="btn-ghost btn-sm">{{ i18n.x('Buka peta penuh', 'Open full map') }}<app-icon name="arrow-right" [size]="14" /></a>
        </div>
        <app-map class="h-72 sm:h-96" [markers]="markers()" fitKey="dashboard" [label]="i18n.x('Peta mini posisi kurir dan truk', 'Mini map of courier and truck positions')" />
      </section>
    </div>
  `,
})
export default class Dashboard {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);

  protected readonly kpi = computed(() => {
    const list = this.store.shipments();
    const clock = this.store.clock();
    const today = dayStart(clock);
    let todayN = 0, transit = 0, ofd = 0, doneN = 0, onTimeN = 0;
    for (const s of list) {
      if (s.createdAt >= today) todayN++;
      if (s.status === 'in-transit') transit++;
      else if (s.status === 'out-for-delivery') ofd++;
      else if (s.status === 'delivered' && s.pod && s.pod.at >= clock - 5 * DAY) {
        doneN++;
        if (s.pod.at <= s.slaAt) onTimeN++;
      }
    }
    return {
      today: todayN,
      transit,
      ofd,
      queue: this.store.pickupQueue().length + this.store.deliveryQueue().length,
      failed: this.store.exceptions().length,
      onTime: doneN ? Math.round((onTimeN / doneN) * 100) : null,
      cod: this.store.couriers().reduce((n, c) => n + c.codOnHand, 0),
      active: this.store.couriers().filter((c) => c.status !== 'offline').length,
    };
  });

  protected readonly trend = computed(() => {
    const start = dayStart(this.store.clock());
    const days = [4, 3, 2, 1, 0].map((k) => start - k * DAY);
    const created = days.map(() => 0);
    const delivered = days.map(() => 0);
    const idx = (t: number) => Math.floor((t - days[0]) / DAY);
    for (const s of this.store.shipments()) {
      const i = idx(s.createdAt);
      if (i >= 0 && i < 5) created[i]++;
      const j = s.pod ? idx(s.pod.at) : -1;
      if (j >= 0 && j < 5) delivered[j]++;
    }
    const series: Series[] = [
      { name: this.i18n.x('Dibuat', 'Created'), values: created, tone: 'brand' },
      { name: this.i18n.x('Terkirim', 'Delivered'), values: delivered, tone: 'ok' },
    ];
    return { labels: days.map((d) => `${this.i18n.weekday(d + 1)} ${this.i18n.shortDate(d + 1)}`), series };
  });

  protected readonly mix = computed<Datum[]>(() => {
    const counts = new Map<ShipmentStatus, number>();
    for (const s of this.store.shipments()) counts.set(s.status, (counts.get(s.status) ?? 0) + 1);
    return GROUPS.map((g) => ({ label: this.i18n.x(g.id, g.en), tone: g.tone, value: g.statuses.reduce((n, st) => n + (counts.get(st) ?? 0), 0) })).filter((d) => d.value > 0);
  });

  protected readonly attention = computed(() => {
    const clock = this.store.clock();
    const rows: { s: Shipment; kind: 'failed' | 'late' | 'risk'; at: number }[] = [];
    const seen = new Set<string>();
    for (const s of this.store.exceptions()) {
      seen.add(s.id);
      rows.push({ s, kind: 'failed', at: s.exception?.at ?? 0 });
    }
    for (const s of this.store.shipments()) {
      if (seen.has(s.id) || isFinal(s.status)) continue;
      const st = slaState(s, clock);
      if (st) rows.push({ s, kind: st, at: s.slaAt });
    }
    return rows.sort((a, b) => Number(b.kind === 'failed') - Number(a.kind === 'failed') || a.at - b.at).slice(0, 8);
  });

  protected readonly feed = computed(() => {
    const all: { s: Shipment; e: TrackingEvent }[] = [];
    for (const s of this.store.shipments()) {
      for (let i = s.events.length - 1; i >= 0 && i >= s.events.length - 3; i--) all.push({ s, e: s.events[i] });
    }
    return all.sort((a, b) => b.e.at - a.e.at).slice(0, 12);
  });

  protected readonly markers = computed<MapMarker[]>(() => {
    const out: MapMarker[] = [];
    for (const c of this.store.couriers()) {
      if (c.status === 'offline') continue;
      const kind = this.store.vehicle(c.vehicleId)?.kind ?? 'motor';
      out.push({ id: 'c-' + c.id, lat: c.lat, lng: c.lng, icon: kind === 'motor' ? 'bike' : kind === 'van' ? 'van' : 'truck', tone: COURIER_TONE[c.status], title: `${c.name} · ${this.labels.courierStatus(c.status)}`, glide: true });
    }
    for (const m of this.store.manifests()) {
      if (m.status !== 'departed') continue;
      out.push({ id: 'm-' + m.id, lat: m.lat, lng: m.lng, icon: m.mode === 'air' ? 'plane' : 'truck', tone: 'accent', title: `${m.id} · ${this.labels.hub(m.from)} → ${this.labels.hub(m.to)}`, glide: true });
    }
    return out;
  });

  protected iconFor(s: ShipmentStatus): IconName {
    return ({ created: 'receipt', 'pickup-assigned': 'user', 'picked-up': 'package', 'at-origin-hub': 'warehouse', 'in-transit': 'truck', 'at-destination-hub': 'warehouse', 'out-for-delivery': 'bike', delivered: 'package-check', 'delivery-failed': 'package-x', returned: 'undo-2', cancelled: 'circle-x' } as Record<ShipmentStatus, IconName>)[s];
  }
}

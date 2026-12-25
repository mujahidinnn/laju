import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUBS, HUB_BY_ID } from '../../core/data/hubs';
import { loadOf, vehicleOf } from '../../core/domain/dispatch';
import { manifestWeight } from '../../core/domain/simulation';
import { Courier } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { LajuMap, MapLine, MapMarker } from '../../shared/components/laju-map';
import { Switch, courierMarkerTone, courierTone, vehicleIcon } from './ops-ui';

type Layer = 'hubs' | 'couriers' | 'linehaul';
interface DRow {
  k: string;
  v: string;
  link?: string[];
}

@Component({
  selector: 'app-live-map',
  imports: [LajuMap, Icon, Avatar, RouterLink, Switch, EmptyState],
  host: { class: 'mx-auto block max-w-[100rem]' },
  template: `
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl sm:text-3xl">{{ i18n.x('Peta langsung', 'Live map') }}</h1>
        <p class="mt-1 text-sm text-muted">{{ i18n.x('Posisi kurir, truk, dan pesawat di seluruh jaringan.', 'Couriers, trucks and flights across the network.') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" class="btn-ghost" (click)="fit()"><app-icon name="crosshair" [size]="16" />{{ i18n.x('Tampilkan semua', 'Fit all') }}</button>
        <button type="button" class="btn-ghost lg:hidden" [attr.aria-expanded]="panel()" aria-controls="map-panel" (click)="panel.set(!panel())"><app-icon name="layers" [size]="16" />{{ i18n.x('Panel', 'Panel') }}</button>
      </div>
    </header>

    <div class="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <app-map class="h-[60dvh] min-h-[22rem] lg:h-[calc(100dvh-12rem)]" [markers]="markers()" [lines]="lines()" [fitKey]="fitKey()" [label]="i18n.x('Peta jaringan Laju', 'Laju network map')" (picked)="pick($event)" />

      <aside id="map-panel" class="card min-h-0 flex-col lg:h-[calc(100dvh-12rem)]" [class]="panel() ? 'flex' : 'hidden lg:flex'" [attr.aria-label]="i18n.x('Panel peta', 'Map panel')">
        <div class="flex flex-wrap gap-x-5 gap-y-1 border-b border-line p-3">
          <h2 class="sr-only">{{ i18n.x('Lapisan dan daftar', 'Layers and list') }}</h2>
          <app-switch [label]="i18n.x('Hub', 'Hubs')" [checked]="layers().has('hubs')" (checkedChange)="toggle('hubs')" />
          <app-switch [label]="i18n.x('Kurir', 'Couriers')" [checked]="layers().has('couriers')" (checkedChange)="toggle('couriers')" />
          <app-switch [label]="i18n.x('Linehaul', 'Linehaul')" [checked]="layers().has('linehaul')" (checkedChange)="toggle('linehaul')" />
        </div>

        @if (detail(); as d) {
          <section class="border-b border-line bg-sunken/60 p-3" [attr.aria-label]="i18n.x('Detail terpilih', 'Selected detail')">
            <div class="flex items-start justify-between gap-2">
              <h3 class="text-sm">{{ d.title }}</h3>
              <button type="button" class="btn-ghost btn-sm !min-h-8" [attr.aria-label]="i18n.x('Tutup detail', 'Close detail')" (click)="selected.set(null)"><app-icon name="x" [size]="14" /></button>
            </div>
            <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              @for (r of d.rows; track r.k) {
                <dt class="text-muted">{{ r.k }}</dt>
                <dd class="font-bold">
                  @if (r.link) { <a [routerLink]="r.link" class="mono text-brand hover:underline">{{ r.v }}</a> } @else { {{ r.v }} }
                </dd>
              }
            </dl>
            @if (d.progress !== null) {
              <div class="mt-2 h-2 overflow-hidden rounded-full bg-surface" role="img" [attr.aria-label]="i18n.x('Perjalanan ', 'Trip ') + d.progress + '%'"><span class="block h-full rounded-full bg-accent" [style.width.%]="d.progress"></span></div>
            }
            @if (d.cta) { <a [routerLink]="d.cta.link" class="btn-ghost btn-sm mt-2">{{ d.cta.text }}</a> }
          </section>
        }

        <div class="border-b border-line p-3">
          <label class="label" for="map-q">{{ i18n.x('Cari kurir atau manifest', 'Search couriers or manifests') }}</label>
          <input id="map-q" type="search" class="field" [value]="q()" (input)="q.set($any($event.target).value)" [placeholder]="i18n.x('Nama, plat, atau MF-…', 'Name, plate or MF-…')" />
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto p-2">
          @if (!list().length) { <app-empty icon="search" [title]="i18n.x('Tidak ada hasil', 'No results')" /> }
          <ul class="space-y-1" [attr.aria-label]="i18n.x('Daftar objek di peta', 'Objects on the map')">
            @for (it of list(); track it.id) {
              <li>
                <button type="button" class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-sm hover:bg-sunken" [class.bg-brand-soft]="selected() === it.id" [attr.aria-pressed]="selected() === it.id" (click)="selected.set(it.id)">
                  @if (it.courier) { <app-avatar [name]="it.courier.name" [hue]="it.courier.hue" [size]="28" /> } @else { <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink"><app-icon [name]="it.icon" [size]="14" /></span> }
                  <span class="min-w-0 flex-1"><span class="block truncate font-bold">{{ it.title }}</span><span class="block truncate text-xs text-muted">{{ it.sub }}</span></span>
                  <span [class]="'chip-' + it.tone">{{ it.status }}</span>
                </button>
              </li>
            }
          </ul>
        </div>
      </aside>
    </div>
  `,
})
export default class LiveMap {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  private readonly labels = inject(Labels);

  protected readonly layers = signal<Set<Layer>>(new Set(['hubs', 'couriers', 'linehaul']));
  protected readonly selected = signal<string | null>(null);
  protected readonly q = signal('');
  protected readonly panel = signal(typeof window !== 'undefined' && window.innerWidth >= 1024);
  protected readonly fitKey = signal(0);

  protected toggle(l: Layer): void {
    this.layers.update((s) => {
      const n = new Set(s);
      if (!n.delete(l)) n.add(l);
      return n;
    });
    this.fit();
  }
  protected fit(): void {
    this.fitKey.update((n) => n + 1);
  }
  protected pick(id: string): void {
    this.selected.set(id);
    this.panel.set(true);
  }

  private readonly departed = computed(() => this.store.manifests().filter((m) => m.status === 'departed'));

  protected readonly markers = computed<MapMarker[]>(() => {
    const out: MapMarker[] = [];
    const layers = this.layers();
    if (layers.has('hubs')) {
      const waiting = new Map<string, number>();
      for (const s of this.store.shipments()) {
        const hub = s.status === 'at-origin-hub' ? s.sender.hub : s.status === 'at-destination-hub' ? s.receiver.hub : null;
        if (hub) waiting.set(hub, (waiting.get(hub) ?? 0) + 1);
      }
      for (const h of HUBS) {
        const n = waiting.get(h.id) ?? 0;
        out.push({ id: `h:${h.id}`, lat: h.lat, lng: h.lng, icon: 'warehouse', tone: 'brand', label: `${h.city} · ${n}`, title: this.i18n.x(`Hub ${h.city}: ${n} paket menunggu`, `${h.city} hub: ${n} parcels waiting`) });
      }
    }
    if (layers.has('couriers')) {
      const w = this.store.world();
      for (const c of w.couriers) {
        if (c.status === 'offline') continue;
        out.push({ id: `c:${c.id}`, lat: c.lat, lng: c.lng, icon: vehicleIcon(vehicleOf(w, c)?.kind), tone: courierMarkerTone(c), pulse: c.status === 'enroute', title: `${c.name}, ${this.labels.courierStatus(c.status)}` });
      }
    }
    if (layers.has('linehaul')) {
      for (const m of this.departed()) {
        out.push({ id: `m:${m.id}`, lat: m.lat, lng: m.lng, icon: m.mode === 'air' ? 'plane' : 'truck', tone: 'accent', glide: true, title: `${m.id}: ${this.labels.hub(m.from)} → ${this.labels.hub(m.to)}` });
      }
    }
    return out;
  });

  protected readonly lines = computed<MapLine[]>(() => {
    const out: MapLine[] = [];
    if (this.layers().has('linehaul')) {
      for (const m of this.departed()) out.push({ id: m.id, points: [[HUB_BY_ID[m.from].lat, HUB_BY_ID[m.from].lng], [HUB_BY_ID[m.to].lat, HUB_BY_ID[m.to].lng]], tone: m.mode === 'air' ? 'info' : 'accent', dashed: true, weight: 2 });
    }
    const sel = this.selected();
    if (sel?.startsWith('c:')) {
      const c = this.store.courier(sel.slice(2));
      const p = c ? this.target(c) : null;
      if (c && p) out.push({ id: 'sel', points: [[c.lat, c.lng], [p.lat, p.lng]], tone: 'brand', weight: 4 });
    }
    return out;
  });

  private target(c: Courier): { lat: number; lng: number } | null {
    if (c.targetId === 'HUB') return HUB_BY_ID[c.hub];
    const s = this.store.shipment(c.targetId);
    return s ? (s.status === 'out-for-delivery' ? s.receiver : s.sender) : null;
  }

  protected readonly list = computed(() => {
    const term = this.q().trim().toLowerCase();
    const w = this.store.world();
    const items: { id: string; title: string; sub: string; status: string; tone: string; icon: ReturnType<typeof vehicleIcon>; courier?: Courier }[] = [];
    if (this.layers().has('couriers')) {
      for (const c of w.couriers) {
        const v = vehicleOf(w, c);
        const hay = `${c.name} ${v?.plate ?? ''} ${this.labels.hub(c.hub)}`.toLowerCase();
        if (term && !hay.includes(term)) continue;
        items.push({ id: `c:${c.id}`, title: c.name, sub: `${this.labels.hub(c.hub)} · ${v?.plate ?? ''}`, status: this.labels.courierStatus(c.status), tone: courierTone(c.status), icon: vehicleIcon(v?.kind), courier: c });
      }
    }
    if (this.layers().has('linehaul')) {
      for (const m of this.departed()) {
        const hay = `${m.id} ${this.labels.hub(m.from)} ${this.labels.hub(m.to)}`.toLowerCase();
        if (term && !hay.includes(term)) continue;
        items.push({ id: `m:${m.id}`, title: m.id, sub: `${this.labels.hub(m.from)} → ${this.labels.hub(m.to)}`, status: this.labels.mode(m.mode), tone: 'info', icon: m.mode === 'air' ? 'plane' : 'truck' });
      }
    }
    return items;
  });

  protected readonly detail = computed(() => {
    const id = this.selected();
    if (!id) return null;
    const x = this.i18n.x.bind(this.i18n);
    const w = this.store.world();
    if (id.startsWith('c:')) {
      const c = this.store.courier(id.slice(2));
      if (!c) return null;
      const v = vehicleOf(w, c);
      const load = loadOf(w, c.id);
      const s = this.store.shipment(c.targetId);
      const rows: DRow[] = [
        { k: x('Status', 'Status'), v: this.labels.courierStatus(c.status) },
        { k: x('Hub', 'Hub'), v: this.labels.hub(c.hub) },
        { k: x('Kendaraan', 'Vehicle'), v: v ? `${this.labels.vehicleKind(v.kind)} ${v.plate}` : '-' },
        { k: x('Muatan', 'Load'), v: `${this.i18n.kg(load.weightKg)} / ${this.i18n.kg(v?.capacityKg ?? 0)}` },
      ];
      if (s) rows.push({ k: x('Menuju', 'Heading to'), v: s.id, link: ['/ops/pesanan', s.id] });
      else if (c.targetId === 'HUB') rows.push({ k: x('Menuju', 'Heading to'), v: x('Hub (setor paket)', 'Hub (drop-off)') });
      return { title: c.name, rows, progress: null as number | null, cta: { text: x('Lihat di halaman Kurir', 'Open in Couriers'), link: ['/ops/kurir'] } };
    }
    if (id.startsWith('m:')) {
      const m = this.store.manifest(id.slice(2));
      if (!m) return null;
      const veh = this.store.vehicle(m.vehicleId);
      const cap = m.mode === 'air' ? 600 : (veh?.capacityKg ?? 0);
      const now = this.store.clock();
      const pct = m.departedAt && m.arriveAt ? Math.round(Math.min(1, Math.max(0, (now - m.departedAt) / (m.arriveAt - m.departedAt))) * 100) : 0;
      const rows: DRow[] = [
        { k: x('Rute', 'Route'), v: `${this.labels.hub(m.from)} → ${this.labels.hub(m.to)}` },
        { k: x('Moda', 'Mode'), v: this.labels.mode(m.mode) },
        { k: x('Muatan', 'Load'), v: `${this.i18n.kg(manifestWeight(w, m))} / ${this.i18n.kg(cap)} · ${m.shipmentIds.length} ${x('paket', 'parcels')}` },
        { k: 'ETA', v: m.arriveAt ? `${this.i18n.time(m.arriveAt)} (${this.i18n.rel(m.arriveAt, now)})` : '-' },
        { k: x('Progres', 'Progress'), v: `${pct}%` },
      ];
      return { title: m.id, rows, progress: pct, cta: { text: x('Buka Linehaul', 'Open Linehaul'), link: ['/ops/linehaul'] } };
    }
    const h = HUB_BY_ID[id.slice(2) as keyof typeof HUB_BY_ID];
    return h ? { title: `Hub ${h.city}`, rows: [{ k: x('Provinsi', 'Province'), v: h.province }] as DRow[], progress: null as number | null, cta: null as { text: string; link: string[] } | null } : null;
  });
}


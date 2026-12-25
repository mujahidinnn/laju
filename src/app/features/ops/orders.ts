import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { HUBS } from '../../core/data/hubs';
import { HubId, ServiceId, Shipment, ShipmentStatus } from '../../core/models/types';
import { ALL_STATUSES } from '../../core/domain/status';
import { SERVICES } from '../../core/domain/tariff';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { downloadCsv } from '../../shared/csv';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { ShipmentLabel } from '../../shared/components/shipment-label';
import { Pager } from '../../shared/components/pager';
import { StatusChip } from '../../shared/components/status-chip';
import { OrderFilter, SORT_KEYS, SortDir, SortKey, filterOrders, slaState, sortOrders } from './order-filter';

const PAGE_SIZE = 15;

@Component({
  selector: 'app-orders',
  imports: [RouterLink, Icon, Pager, StatusChip, EmptyState, ShipmentLabel],
  template: `
    <div class="no-print mx-auto max-w-7xl space-y-4">
      <header class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="text-2xl sm:text-3xl">{{ i18n.x('Pesanan', 'Orders') }}</h1>
          <p class="mt-1 text-sm text-muted">{{ i18n.x('Semua kiriman, terbaru di atas. Filter tersimpan di URL sehingga bisa dibagikan.', 'Every shipment, newest first. Filters live in the URL so they can be shared.') }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-ghost" (click)="exportCsv()" [disabled]="!rows().length"><app-icon name="download" [size]="16" />{{ selected().size ? i18n.x('Ekspor CSV (' + selected().size + ' dipilih)', 'Export CSV (' + selected().size + ' selected)') : i18n.x('Ekspor CSV', 'Export CSV') }}</button>
          <a routerLink="/ops/pesanan/baru" class="btn-accent"><app-icon name="plus" [size]="16" />{{ i18n.x('Pesanan baru', 'New order') }}</a>
        </div>
      </header>

      <form class="card card-pad grid gap-3 sm:grid-cols-2 lg:grid-cols-6" role="search" [attr.aria-label]="i18n.x('Filter pesanan', 'Filter orders')" (submit)="$event.preventDefault()">
        <div class="sm:col-span-2 lg:col-span-2">
          <label class="label" for="f-q">{{ i18n.x('Cari', 'Search') }}</label>
          <div class="relative">
            <app-icon name="search" [size]="16" class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
            <input id="f-q" type="search" class="field ps-9" [placeholder]="i18n.x('Resi, nama, atau kota', 'Tracking no., name or city')" [value]="qText()" (input)="onSearch($any($event.target).value)" autocomplete="off" />
          </div>
        </div>
        <div>
          <label class="label" for="f-status">Status</label>
          <select id="f-status" class="field" (change)="set({ status: $any($event.target).value })">
            <option value="" [selected]="!f().status">{{ i18n.x('Semua', 'All') }} ({{ i18n.num(store.shipments().length) }})</option>
            @for (st of statuses; track st) { <option [value]="st" [selected]="f().status === st">{{ labels.status(st) }} ({{ i18n.num(counts().get(st) ?? 0) }})</option> }
          </select>
        </div>
        <div>
          <label class="label" for="f-service">{{ i18n.x('Layanan', 'Service') }}</label>
          <select id="f-service" class="field" (change)="set({ service: $any($event.target).value })">
            <option value="" [selected]="!f().service">{{ i18n.x('Semua', 'All') }}</option>
            @for (sv of services; track sv) { <option [value]="sv" [selected]="f().service === sv">{{ labels.service(sv) }}</option> }
          </select>
        </div>
        <div>
          <label class="label" for="f-from">{{ i18n.x('Hub asal', 'Origin hub') }}</label>
          <select id="f-from" class="field" (change)="set({ from: $any($event.target).value })">
            <option value="" [selected]="!f().from">{{ i18n.x('Semua', 'All') }}</option>
            @for (h of hubs; track h.id) { <option [value]="h.id" [selected]="f().from === h.id">{{ h.city }}</option> }
          </select>
        </div>
        <div>
          <label class="label" for="f-to">{{ i18n.x('Hub tujuan', 'Destination hub') }}</label>
          <select id="f-to" class="field" (change)="set({ to: $any($event.target).value })">
            <option value="" [selected]="!f().to">{{ i18n.x('Semua', 'All') }}</option>
            @for (h of hubs; track h.id) { <option [value]="h.id" [selected]="f().to === h.id">{{ h.city }}</option> }
          </select>
        </div>
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-2 lg:col-span-6">
          <label class="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" [checked]="f().cod" (change)="set({ cod: $any($event.target).checked ? '1' : null })" />{{ i18n.x('Hanya COD', 'COD only') }}</label>
          <label class="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" [checked]="f().late" (change)="set({ late: $any($event.target).checked ? '1' : null })" />{{ i18n.x('Hanya terlambat (lewat SLA)', 'Late only (past SLA)') }}</label>
          @if (active()) { <button type="button" class="btn-ghost btn-sm ms-auto" (click)="clear()"><app-icon name="rotate-ccw" [size]="14" />{{ i18n.x('Reset filter', 'Reset filters') }}</button> }
        </div>
      </form>

      <div class="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <p class="text-sm text-muted" role="status" aria-live="polite">{{ i18n.x(i18n.num(rows().length) + ' pesanan ditemukan', i18n.num(rows().length) + (rows().length === 1 ? ' order found' : ' orders found')) }}</p>
        @if (selected().size) {
          <div class="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-brand-soft px-3 py-1.5" role="group" [attr.aria-label]="i18n.x('Aksi massal', 'Bulk actions')">
            <span class="text-sm font-bold text-brand">{{ i18n.x(selected().size + ' dipilih', selected().size + ' selected') }}</span>
            <button type="button" class="btn-ghost btn-sm" (click)="printLabels()"><app-icon name="printer" [size]="14" />{{ i18n.x('Cetak label', 'Print labels') }}</button>
            <button type="button" class="btn-ghost btn-sm" (click)="selected.set(empty)">{{ i18n.x('Batal pilih', 'Clear selection') }}</button>
          </div>
        }
      </div>

      <div class="card overflow-hidden">
        @if (rows().length) {
          <div class="overflow-x-auto" role="region" tabindex="0" [attr.aria-label]="i18n.x('Tabel pesanan, geser untuk melihat kolom lain', 'Orders table, scroll sideways for more columns')">
            <table class="tbl min-w-[60rem]">
              <caption class="sr-only">{{ i18n.x('Daftar pesanan', 'Order list') }}</caption>
              <thead>
                <tr>
                  <th scope="col" class="w-10"><input type="checkbox" [checked]="allSelected()" [indeterminate]="someSelected()" (change)="toggleAll($any($event.target).checked)" [attr.aria-label]="i18n.x('Pilih semua di halaman ini', 'Select all on this page')" /></th>
                  @for (c of cols(); track c.key) {
                    <th scope="col" [attr.aria-sort]="ariaSort(c.key)">
                      <button type="button" class="inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:text-ink" (click)="sortBy(c.key)">{{ c.label }}<app-icon [name]="sort() === c.key ? (dir() === 'asc' ? 'chevron-up' : 'chevron-down') : 'arrow-up-down'" [size]="12" /></button>
                    </th>
                  }
                  <th scope="col">{{ i18n.x('Rute', 'Route') }}</th>
                  <th scope="col">SLA</th>
                </tr>
              </thead>
              <tbody>
                @for (s of pageRows(); track s.id) {
                  <tr [class.bg-brand-soft]="selected().has(s.id)">
                    <td><input type="checkbox" [checked]="selected().has(s.id)" (change)="toggle(s.id)" [attr.aria-label]="i18n.x('Pilih ' + s.id, 'Select ' + s.id)" /></td>
                    <td><a [routerLink]="['/ops/pesanan', s.id]" class="mono font-bold text-brand underline-offset-2 hover:underline">{{ s.id }}</a>@if (s.codIdr > 0) { <span class="chip-warn ms-2">COD</span> }</td>
                    <td class="whitespace-nowrap text-muted">{{ i18n.shortDate(s.createdAt) }}, {{ i18n.clock(s.createdAt) }}</td>
                    <td><app-status-chip [status]="s.status" /></td>
                    <td>{{ labels.service(s.service) }}</td>
                    <td class="whitespace-nowrap tabular-nums">{{ i18n.kg(s.fee.chargeableKg) }}</td>
                    <td class="whitespace-nowrap font-bold tabular-nums">{{ i18n.idr(s.fee.total) }}</td>
                    <td class="whitespace-nowrap">{{ labels.hub(s.sender.hub) }} → {{ labels.hub(s.receiver.hub) }}</td>
                    <td>
                      @switch (sla(s)) {
                        @case ('late') { <span class="chip-bad"><app-icon name="triangle-alert" [size]="12" />{{ i18n.x('Terlambat', 'Late') }}</span> }
                        @case ('risk') { <span class="chip-warn"><app-icon name="timer" [size]="12" />{{ i18n.x('Berisiko', 'At risk') }}</span> }
                        @default { <span class="text-muted" aria-label="OK">–</span> }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="border-t border-line px-3"><app-pager [total]="rows().length" [pageSize]="size" [page]="page()" (pageChange)="goPage($event)" /></div>
        } @else {
          <app-empty icon="package-search" [title]="i18n.x('Tidak ada pesanan yang cocok', 'No orders match')" [hint]="i18n.x('Coba ubah kata kunci atau longgarkan filter.', 'Try another keyword or loosen the filters.')">
            @if (active()) { <button type="button" class="btn-primary mt-2" (click)="clear()">{{ i18n.x('Reset filter', 'Reset filters') }}</button> }
          </app-empty>
        }
      </div>
    </div>

    @if (printing().length) {
      <div class="print-area hidden space-y-4 print:block">
        @for (s of printing(); track s.id) { <app-label [shipment]="s" /> }
      </div>
    }
  `,
})
export default class Orders {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly size = PAGE_SIZE;
  protected readonly hubs = HUBS;
  protected readonly services = SERVICES;
  protected readonly statuses = ALL_STATUSES;
  protected readonly empty = new Set<string>();

  private readonly params = toSignal(this.route.queryParamMap.pipe(map((p) => ({ q: p.get('q') ?? '', status: p.get('status') ?? '', service: p.get('service') ?? '', from: p.get('from') ?? '', to: p.get('to') ?? '', cod: p.get('cod') === '1', late: p.get('late') === '1', sort: p.get('sort') ?? '', dir: p.get('dir') ?? '', page: Number(p.get('page')) || 1 }))), { requireSync: true });

  protected readonly f = computed<OrderFilter>(() => {
    const p = this.params();
    return {
      q: p.q,
      status: ALL_STATUSES.includes(p.status as ShipmentStatus) ? (p.status as ShipmentStatus) : '',
      service: SERVICES.includes(p.service as ServiceId) ? (p.service as ServiceId) : '',
      from: HUBS.some((h) => h.id === p.from) ? (p.from as HubId) : '',
      to: HUBS.some((h) => h.id === p.to) ? (p.to as HubId) : '',
      cod: p.cod,
      late: p.late,
    };
  });
  protected readonly sort = computed<SortKey>(() => (SORT_KEYS.includes(this.params().sort as SortKey) ? (this.params().sort as SortKey) : 'createdAt'));
  protected readonly dir = computed<SortDir>(() => (this.params().dir === 'asc' ? 'asc' : this.params().dir === 'desc' ? 'desc' : this.sort() === 'createdAt' ? 'desc' : 'asc'));
  protected readonly page = computed(() => Math.min(this.params().page, Math.max(1, Math.ceil(this.rows().length / PAGE_SIZE))));
  protected readonly qText = linkedSignal(() => this.f().q);
  protected readonly active = computed(() => !!(this.f().q || this.f().status || this.f().service || this.f().from || this.f().to || this.f().cod || this.f().late));

  protected readonly counts = computed(() => {
    const m = new Map<ShipmentStatus, number>();
    for (const s of this.store.shipments()) m.set(s.status, (m.get(s.status) ?? 0) + 1);
    return m;
  });

  protected readonly rows = computed(() => sortOrders(filterOrders(this.store.shipments(), this.f(), this.store.clock()), this.sort(), this.dir()));
  protected readonly pageRows = computed(() => this.rows().slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE));

  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly allSelected = computed(() => this.pageRows().length > 0 && this.pageRows().every((s) => this.selected().has(s.id)));
  protected readonly someSelected = computed(() => !this.allSelected() && this.pageRows().some((s) => this.selected().has(s.id)));
  protected readonly printing = signal<Shipment[]>([]);

  protected readonly cols = computed<{ key: SortKey; label: string }[]>(() => [
    { key: 'id', label: this.i18n.x('Resi', 'Tracking no.') },
    { key: 'createdAt', label: this.i18n.x('Dibuat', 'Created') },
    { key: 'status', label: 'Status' },
    { key: 'service', label: this.i18n.x('Layanan', 'Service') },
    { key: 'weight', label: this.i18n.x('Berat', 'Weight') },
    { key: 'total', label: 'Total' },
  ]);

  private timer?: ReturnType<typeof setTimeout>;

  protected sla = (s: Shipment) => slaState(s, this.store.clock());

  protected set(patch: Params): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { page: null, ...patch }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected goPage(p: number): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { page: p > 1 ? p : null }, queryParamsHandling: 'merge' });
  }

  protected onSearch(v: string): void {
    this.qText.set(v);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.set({ q: v.trim() || null }), 200);
  }

  protected clear(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  protected sortBy(k: SortKey): void {
    const dir: SortDir = this.sort() === k ? (this.dir() === 'asc' ? 'desc' : 'asc') : k === 'createdAt' || k === 'total' || k === 'weight' ? 'desc' : 'asc';
    this.set({ sort: k, dir });
  }

  protected ariaSort(k: SortKey): 'ascending' | 'descending' | 'none' {
    return this.sort() !== k ? 'none' : this.dir() === 'asc' ? 'ascending' : 'descending';
  }

  protected toggle(id: string): void {
    const n = new Set(this.selected());
    if (!n.delete(id)) n.add(id);
    this.selected.set(n);
  }

  protected toggleAll(on: boolean): void {
    const n = new Set(this.selected());
    for (const s of this.pageRows()) on ? n.add(s.id) : n.delete(s.id);
    this.selected.set(n);
  }

  protected printLabels(): void {
    this.printing.set(this.store.shipments().filter((s) => this.selected().has(s.id)));
    setTimeout(() => {
      window.print();
      this.printing.set([]);
    }, 80);
  }

  /** Exports the selection when there is one, otherwise every filtered row (not just this page). */
  protected exportCsv(): void {
    const sel = this.selected();
    const list = sel.size ? this.rows().filter((s) => sel.has(s.id)) : this.rows();
    const i = this.i18n;
    downloadCsv(
      `laju-pesanan-${new Date().toISOString().slice(0, 10)}.csv`,
      ['resi', 'created_at', 'status', 'service', 'origin', 'destination', 'sender', 'receiver', 'chargeable_kg', 'cod_idr', 'total_idr', 'sla'],
      list.map((s) => [s.id, i.dateTime(s.createdAt), this.labels.status(s.status), this.labels.service(s.service), this.labels.hub(s.sender.hub), this.labels.hub(s.receiver.hub), s.sender.name, s.receiver.name, s.fee.chargeableKg, s.codIdr, s.fee.total, this.sla(s) ?? 'ok']),
    );
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { isLate } from '../../core/domain/ops';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { downloadCsv } from '../../shared/csv';
import { BarList, ColumnChart, Datum, Donut } from '../../shared/components/charts';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { StatCard } from '../../shared/components/stat-card';
import { ReportRange, buildReport, inRange } from './reports-calc';

const RANGES: ReportRange[] = ['all', '3d', 'today'];

@Component({
  selector: 'app-reports',
  imports: [Icon, StatCard, BarList, ColumnChart, Donut, EmptyState],
  host: { class: 'mx-auto block max-w-7xl' },
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl sm:text-3xl">{{ i18n.x('Laporan', 'Reports') }}</h1>
        <p class="mt-1 text-sm text-muted">{{ i18n.x('Ringkasan kinerja berdasarkan pesanan yang dibuat pada rentang waktu terpilih (jam simulasi).', 'Performance summary of orders created in the selected range (simulated clock).') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex overflow-hidden rounded-xl border border-line" role="group" [attr.aria-label]="i18n.x('Rentang waktu', 'Time range')">
          @for (r of ranges; track r) {
            <button type="button" class="min-h-10 px-3.5 text-sm font-bold" [class]="range() === r ? 'bg-brand text-brand-on' : 'bg-surface text-ink hover:bg-sunken'" [attr.aria-pressed]="range() === r" (click)="range.set(r)">{{ rangeLabel(r) }}</button>
          }
        </div>
        <button type="button" class="btn-ghost" [disabled]="!list().length" (click)="exportCsv()"><app-icon name="download" [size]="16" />Export CSV</button>
      </div>
    </header>

    @if (!list().length) {
      <div class="card mt-4"><app-empty icon="chart-column" [title]="i18n.x('Belum ada pesanan pada rentang ini', 'No orders in this range')" [hint]="i18n.x('Pilih rentang lain atau tunggu pesanan baru dari simulator.', 'Pick another range or wait for new orders from the simulator.')" /></div>
    } @else {
      <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <app-stat [label]="i18n.x('Pengiriman', 'Shipments')" [value]="i18n.num(r().count)" icon="package" />
        <app-stat [label]="i18n.x('Terkirim', 'Delivered')" [value]="i18n.num(r().delivered)" icon="package-check" tone="ok" />
        <app-stat [label]="i18n.x('Tepat waktu', 'On time')" [value]="i18n.dec(r().onTimePct) + '%'" icon="timer" tone="info" [hint]="i18n.x('dari yang terkirim', 'of delivered')" />
        <app-stat [label]="i18n.x('Gagal antar pertama', 'First attempt failed')" [value]="i18n.dec(r().failedFirstPct) + '%'" icon="package-x" tone="bad" />
        <app-stat [label]="i18n.x('Rerata waktu antar', 'Avg delivery time')" [value]="i18n.dec(r().avgDeliveryHours) + ' ' + i18n.x('jam', 'h')" icon="clock" tone="warn" />
        <app-stat [label]="i18n.x('Pendapatan', 'Revenue')" [value]="i18n.idrShort(r().revenue)" icon="wallet" tone="accent" [hint]="i18n.idr(r().revenue)" />
      </div>

      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <section class="card card-pad" aria-labelledby="rp-day">
          <h2 id="rp-day" class="mb-3 text-base">{{ i18n.x('Volume per hari', 'Volume per day') }}</h2>
          <app-columns [data]="days()" [label]="i18n.x('Volume per hari', 'Volume per day')" [format]="fmtNum" />
        </section>
        <section class="card card-pad" aria-labelledby="rp-svc">
          <h2 id="rp-svc" class="mb-3 text-base">{{ i18n.x('Per layanan', 'By service') }}</h2>
          <app-bars [data]="services()" [label]="i18n.x('Jumlah per layanan', 'Count by service')" />
          <ul class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-muted" [attr.aria-label]="i18n.x('Pendapatan per layanan', 'Revenue by service')">
            @for (s of r().byService; track s.service) { <li class="flex justify-between gap-2"><span>{{ labels.service(s.service) }}</span><span class="font-bold tabular-nums text-ink">{{ i18n.idr(s.revenue) }}</span></li> }
          </ul>
        </section>
        <section class="card card-pad" aria-labelledby="rp-route">
          <h2 id="rp-route" class="mb-3 text-base">{{ i18n.x('8 rute teramai', 'Top 8 routes') }}</h2>
          <app-bars [data]="routes()" [label]="i18n.x('Rute teramai', 'Top routes')" />
        </section>
        <section class="card card-pad" aria-labelledby="rp-fail">
          <h2 id="rp-fail" class="mb-3 text-base">{{ i18n.x('Alasan gagal antar', 'Failure reasons') }}</h2>
          @if (reasons().length) { <app-donut [data]="reasons()" [label]="i18n.x('Alasan gagal antar', 'Failure reasons')" /> } @else { <app-empty icon="package-check" [title]="i18n.x('Tidak ada kegagalan', 'No failures')" /> }
        </section>
      </div>

      <section class="card mt-4" aria-labelledby="rp-hub">
        <h2 id="rp-hub" class="border-b border-line px-4 py-3 text-base">{{ i18n.x('Kinerja per hub', 'Hub performance') }}</h2>
        <div class="relative overflow-x-auto">
          <table class="tbl">
            <caption class="sr-only">{{ i18n.x('Kinerja per hub. Dibuat dihitung dari hub asal, kolom lain dari hub tujuan.', 'Hub performance. Created counts by origin hub, other columns by destination hub.') }}</caption>
            <thead><tr><th scope="col">Hub</th><th scope="col" class="!text-end">{{ i18n.x('Dibuat (asal)', 'Created (origin)') }}</th><th scope="col" class="!text-end">{{ i18n.x('Terkirim (tujuan)', 'Delivered (dest.)') }}</th><th scope="col" class="!text-end">{{ i18n.x('Rerata transit', 'Avg transit') }}</th><th scope="col" class="!text-end">{{ i18n.x('Terlambat', 'Late') }}</th></tr></thead>
            <tbody>
              @for (h of r().hubs; track h.hub) {
                <tr>
                  <th scope="row" class="!text-sm !normal-case !tracking-normal text-ink">{{ labels.hub(h.hub) }}</th>
                  <td class="text-end tabular-nums">{{ h.created }}</td>
                  <td class="text-end tabular-nums">{{ h.delivered }}</td>
                  <td class="text-end tabular-nums">{{ h.avgTransitHours ? i18n.dec(h.avgTransitHours) + ' ' + i18n.x('jam', 'h') : '-' }}</td>
                  <td class="text-end tabular-nums">@if (h.late) { <span class="chip-bad">{{ h.late }}</span> } @else { 0 }</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
})
export default class Reports {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly toast = inject(ToastService);
  protected readonly ranges = RANGES;
  protected readonly range = signal<ReportRange>('all');
  protected readonly fmtNum = (n: number) => this.i18n.num(n);

  protected rangeLabel(r: ReportRange): string {
    return { all: this.i18n.x('Semua riwayat', 'All history'), '3d': this.i18n.x('3 hari terakhir', 'Last 3 days'), today: this.i18n.x('Hari ini', 'Today') }[r];
  }

  protected readonly list = computed(() => inRange(this.store.shipments(), this.range(), this.store.clock()));
  protected readonly r = computed(() => buildReport(this.list(), this.store.clock()));
  protected readonly days = computed<Datum[]>(() => this.r().perDay.map((d) => ({ label: this.i18n.shortDate(d.day + 12 * 3_600_000), value: d.count })));
  protected readonly services = computed<Datum[]>(() => this.r().byService.map((s) => ({ label: this.labels.service(s.service), value: s.count, tone: 'brand' })));
  protected readonly routes = computed<Datum[]>(() => this.r().routes.map((x) => ({ label: `${this.labels.hub(x.from)} → ${this.labels.hub(x.to)}`, value: x.count, tone: 'accent' })));
  protected readonly reasons = computed<Datum[]>(() => {
    const tones = ['bad', 'warn', 'info', 'accent', 'brand', 'muted'] as const;
    return this.r().failReasons.map((f, i) => ({ label: this.labels.failReason(f.reason), value: f.count, tone: tones[i % tones.length] }));
  });

  protected exportCsv(): void {
    const w = this.store.world();
    const x = this.i18n.x.bind(this.i18n);
    const rows = this.list().map((s) => [s.id, this.i18n.dateTime(s.createdAt), this.labels.service(s.service), this.labels.hub(s.sender.hub), this.labels.hub(s.receiver.hub), this.labels.status(s.status), s.parcel.weightKg, s.fee.total, s.codIdr, s.pod ? this.i18n.dateTime(s.pod.at) : '', isLate(w, s) ? x('Ya', 'Yes') : x('Tidak', 'No')]);
    downloadCsv(`laju-laporan-${this.range()}.csv`, ['Resi', x('Dibuat', 'Created'), x('Layanan', 'Service'), x('Asal', 'Origin'), x('Tujuan', 'Destination'), 'Status', x('Berat (kg)', 'Weight (kg)'), x('Biaya (Rp)', 'Fee (IDR)'), 'COD (Rp)', x('Diterima', 'Delivered at'), x('Terlambat', 'Late')], rows);
    this.toast.show(x(`${rows.length} baris diekspor`, `${rows.length} rows exported`));
  }
}

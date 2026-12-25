import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUB_BY_ID } from '../../core/data/hubs';
import { loadOf, orderedTasks } from '../../core/domain/dispatch';
import { distanceKm } from '../../core/domain/geo';
import { MIN } from '../../core/domain/ops';
import { Shipment } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { SessionService } from '../../core/services/session.service';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { LajuMap, MapLine, MapMarker } from '../../shared/components/laju-map';
import { etaMinutes, todayDone } from './courier-utils';
import { PausedNote } from './paused-note';

@Component({
  selector: 'app-tasks',
  imports: [RouterLink, Icon, EmptyState, LajuMap, PausedNote],
  template: `
    @if (me(); as c) {
      <h1 class="text-2xl">{{ i18n.x('Tugas hari ini', 'Today’s tasks') }}</h1>
      <app-paused-note />

      <section class="card card-pad mt-3" [attr.aria-label]="i18n.x('Status shift', 'Shift status')">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ i18n.x('Status', 'Status') }}</p>
            <p class="flex items-center gap-2 font-extrabold" aria-live="polite">
              <span class="h-2.5 w-2.5 rounded-full" [class]="c.status === 'offline' ? 'bg-muted' : 'bg-ok'"></span>{{ labels.courierStatus(c.status) }}
            </p>
          </div>
          @if (c.status === 'offline') {
            <button type="button" class="btn-accent" (click)="store.setDuty(c.id, true)"><app-icon name="play" [size]="16" />{{ i18n.x('Mulai shift', 'Start shift') }}</button>
          } @else {
            <button type="button" class="btn-ghost" [disabled]="!!c.targetId" (click)="endShift(c.id)"><app-icon name="log-out" [size]="16" />{{ i18n.x('Akhiri shift', 'End shift') }}</button>
          }
        </div>
        @if (c.status === 'offline') {
          <p class="mt-3 flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn"><app-icon name="circle-alert" [size]="16" class="mt-0.5" />{{ i18n.x('Kamu sedang tidak bertugas. Mulai shift agar muncul di peta operator dan bisa menerima tugas baru; tugas yang sudah ada tetap tampil di bawah.', 'You are off duty. Start your shift to show on the operator map and receive new tasks; tasks you already hold stay visible below.') }}</p>
        } @else if (c.targetId) {
          <p class="mt-3 text-xs text-muted">{{ i18n.x('Selesaikan tugas yang sedang berjalan sebelum mengakhiri shift. Mengakhiri shift otomatis menyetor COD yang kamu pegang.', 'Finish your current task before ending the shift. Ending a shift deposits the COD you hold automatically.') }}</p>
        } @else {
          <p class="mt-3 text-xs text-muted">{{ i18n.x('Mengakhiri shift otomatis menyetor COD yang kamu pegang.', 'Ending a shift deposits the COD you hold automatically.') }}</p>
        }
        <dl class="mt-4 grid grid-cols-4 gap-2 text-center">
          @for (k of counters(); track k.label) {
            <div class="flex flex-col rounded-xl bg-sunken px-1 py-2">
              <dd class="order-2 text-xl font-extrabold tabular-nums">{{ k.value }}</dd>
              <dt class="order-1 text-[11px] font-bold leading-tight text-muted">{{ k.label }}</dt>
            </div>
          }
        </dl>
      </section>

      @if (carried() > 0) {
        <section class="card card-pad mt-3 border-accent" [attr.aria-label]="i18n.x('Setor ke hub', 'Drop at hub')">
          <div class="flex items-start gap-3">
            <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><app-icon name="warehouse" [size]="20" /></span>
            <div class="min-w-0 flex-1">
              <h2 class="text-base">{{ i18n.x(carried() + ' paket untuk disetor ke hub', carried() + (carried() === 1 ? ' parcel' : ' parcels') + ' to drop at hub') }}</h2>
              <p class="text-sm text-muted">{{ i18n.x('Hub ' + labels.hub(c.hub), labels.hub(c.hub) + ' hub') }}</p>
              @if (hubActive() && c.status === 'enroute') {
                <p class="mt-1 text-sm font-semibold" aria-live="polite">{{ i18n.x('Menuju hub · sisa ', 'Heading to hub · ') }}{{ i18n.km(remainingKm()) }}{{ i18n.x('', ' left') }} · ETA {{ i18n.duration(eta(remainingKm())) }}</p>
              }
            </div>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            @if (hubActive() && c.status === 'service') {
              <button type="button" class="btn-accent flex-1" [disabled]="busy()" (click)="drop(c.id)"><app-icon name="package-check" [size]="16" />{{ i18n.x('Setor di hub', 'Drop at hub') }}</button>
            } @else if (hubActive() && c.status === 'enroute') {
              <button type="button" class="btn-primary flex-1" (click)="store.arrive(c.id)"><app-icon name="map-pin" [size]="16" />{{ i18n.x('Saya sudah tiba', 'I’ve arrived') }}</button>
            } @else {
              <button type="button" class="btn-primary flex-1" [disabled]="c.status === 'offline'" (click)="store.startTask(c.id, 'HUB')"><app-icon name="navigation" [size]="16" />{{ i18n.x('Ke hub', 'Go to hub') }}</button>
            }
          </div>
        </section>
      }

      @if (active(); as a) {
        <section class="mt-4" aria-labelledby="active-h">
          <h2 id="active-h" class="mb-2 text-base">{{ i18n.x('Sedang dikerjakan', 'In progress') }}</h2>
          <a [routerLink]="['/kurir/tugas', a.shipment.id]" class="card card-pad block border-2 border-brand bg-brand-soft/40">
            <div class="flex items-center justify-between gap-2">
              <span [class]="a.kind === 'pickup' ? 'chip-info' : 'chip-warn'">{{ a.kind === 'pickup' ? i18n.x('Jemput', 'Pickup') : i18n.x('Antar', 'Delivery') }}</span>
              <span class="chip-brand">{{ c.status === 'service' ? i18n.x('Di lokasi', 'At location') : i18n.x('Dalam perjalanan', 'On the way') }}</span>
            </div>
            <p class="mt-2 font-extrabold">{{ a.name }}</p>
            <p class="text-sm text-muted">{{ a.address }}</p>
            @if (c.status === 'enroute') {
              <p class="mt-2 text-sm font-semibold" aria-live="polite">{{ i18n.x('Menuju lokasi · sisa ', 'Heading there · ') }}{{ i18n.km(remainingKm()) }}{{ i18n.x('', ' left') }} · ETA {{ i18n.duration(eta(remainingKm())) }}</p>
              <div class="mt-2 h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" [attr.aria-valuenow]="progress()" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="i18n.x('Kemajuan perjalanan', 'Trip progress')"><div class="h-full rounded-full bg-brand transition-[width]" [style.width.%]="progress()"></div></div>
            } @else {
              <p class="mt-2 text-sm font-semibold text-ok">{{ i18n.x('Kamu sudah di lokasi. Lanjutkan untuk konfirmasi.', 'You are at the location. Continue to confirm.') }}</p>
            }
            <span class="mt-3 inline-flex items-center gap-1 text-sm font-bold text-brand">{{ i18n.x('Buka tugas', 'Open task') }}<app-icon name="chevron-right" [size]="16" /></span>
          </a>
        </section>
      }

      @if (rows().length === 0 && carried() === 0 && !active()) {
        <section class="card mt-4" [attr.aria-label]="i18n.x('Tidak ada tugas', 'No tasks')">
          <app-empty [title]="i18n.x('Menunggu dispatch…', 'Waiting for dispatch…')" [hint]="i18n.x('Belum ada tugas. Operator atau auto-dispatch akan menugaskan penjemputan dan pengantaran ke kamu; daftar ini terisi sendiri.', 'No tasks yet. The operator console or auto-dispatch will assign pickups and deliveries to you; this list fills in by itself.')" icon="package-search">
            <p class="mt-1 max-w-xs text-sm text-muted">{{ i18n.x('Coba sendiri: buka ', 'Try it: open ') }}<a class="font-bold text-brand underline" routerLink="/ops/dispatch" target="_blank" rel="noopener">/ops/dispatch</a>{{ i18n.x(' di tab lain, lalu seret paket ke kurirmu.', ' in another tab and drag a parcel onto your courier.') }}</p>
          </app-empty>
        </section>
      }

      @if (rows().length > 0) {
        <section class="mt-4" aria-labelledby="list-h">
          <h2 id="list-h" class="mb-2 text-base">{{ i18n.x('Urutan tugas', 'Task order') }} <span class="text-muted">({{ rows().length }})</span></h2>
          <ol class="space-y-3">
            @for (r of rows(); track r.shipment.id) {
              <li>
                <a [routerLink]="['/kurir/tugas', r.shipment.id]" class="card card-pad block min-h-11 transition hover:bg-sunken" [class.opacity-70]="r.active">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs font-extrabold text-brand-on" aria-hidden="true">{{ r.n }}</span>
                    <span [class]="r.kind === 'pickup' ? 'chip-info' : 'chip-warn'">{{ r.kind === 'pickup' ? i18n.x('Jemput', 'Pickup') : i18n.x('Antar', 'Delivery') }}</span>
                    @if (r.shipment.codIdr > 0) { <span class="chip-ok"><app-icon name="banknote" [size]="12" />COD {{ i18n.idr(r.shipment.codIdr) }}</span> }
                    @if (r.sla; as s) { <span [class]="'chip-' + s.tone">{{ s.text }}</span> }
                  </div>
                  <p class="mono mt-2 text-xs text-muted">{{ r.shipment.id }}</p>
                  <p class="font-extrabold">{{ r.name }}</p>
                  <p class="line-clamp-2 text-sm text-muted">{{ r.address }}</p>
                  <p class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted">
                    <span class="inline-flex items-center gap-1"><app-icon name="route" [size]="14" />{{ i18n.km(r.km) }}</span>
                    <span class="inline-flex items-center gap-1"><app-icon name="clock" [size]="14" />ETA {{ i18n.duration(eta(r.km)) }}</span>
                    <span class="inline-flex items-center gap-1"><app-icon name="scale" [size]="14" />{{ i18n.kg(r.shipment.parcel.weightKg) }}</span>
                    <span>{{ labels.service(r.shipment.service) }}</span>
                  </p>
                </a>
              </li>
            }
          </ol>
        </section>
      }

      @if (markers().length > 1) {
        <section class="mt-5" aria-labelledby="map-h">
          <h2 id="map-h" class="mb-2 text-base">{{ i18n.x('Peta rute', 'Route map') }}</h2>
          <app-map class="h-64" [markers]="markers()" [lines]="lines()" [fitKey]="fitKey()" [label]="i18n.x('Peta rute tugas', 'Task route map')" />
          <p class="mt-1 text-xs text-muted">{{ i18n.x('Garis lurus antar titik, bukan rute jalan.', 'Straight lines between stops, not road routes.') }}</p>
        </section>
      }
    }
  `,
})
export default class Tasks {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  protected readonly busy = signal(false);

  protected readonly me = computed(() => this.store.courier(this.session.courierId()));
  private readonly vehicleKind = computed(() => this.store.vehicle(this.me()?.vehicleId)?.kind ?? 'motor');
  private readonly ordered = computed(() => {
    const c = this.me();
    return c ? orderedTasks(this.store.world(), c) : [];
  });
  protected readonly carried = computed(() => {
    const c = this.me();
    return c ? loadOf(this.store.world(), c.id).carried.length : 0;
  });
  protected readonly hubActive = computed(() => this.me()?.targetId === 'HUB');

  protected readonly eta = (km: number) => etaMinutes(km, this.vehicleKind());

  private readonly all = computed(() => {
    const c = this.me();
    if (!c) return [];
    const now = this.store.clock();
    return this.ordered().map((t, i) => {
      const side = t.kind === 'pickup' ? t.shipment.sender : t.shipment.receiver;
      return {
        n: i + 1,
        kind: t.kind,
        shipment: t.shipment,
        name: side.name,
        address: side.address,
        km: distanceKm(c, side),
        active: c.targetId === t.shipment.id && c.status !== 'idle',
        sla: t.kind === 'delivery' ? this.sla(t.shipment, now) : null,
      };
    });
  });
  protected readonly active = computed(() => this.all().find((r) => r.active));
  protected readonly rows = computed(() => this.all().filter((r) => !r.active));

  protected readonly counters = computed(() => {
    const c = this.me();
    if (!c) return [];
    const done = todayDone(this.store.world(), c.id);
    const n = (k: string) => done.filter((d) => d.kind === k).length;
    return [
      { label: this.i18n.x('Terkirim', 'Delivered'), value: n('delivered') },
      { label: this.i18n.x('Gagal', 'Failed'), value: n('failed') },
      { label: this.i18n.x('Dijemput', 'Picked up'), value: n('pickup') },
      { label: this.i18n.x('Sisa', 'Left'), value: this.all().length + this.carried() },
    ];
  });

  protected readonly remainingKm = computed(() => {
    const c = this.me();
    if (!c) return 0;
    if (c.targetId === 'HUB') return distanceKm(c, HUB_BY_ID[c.hub]);
    const a = this.active();
    return a ? a.km : 0;
  });

  private readonly baseline = signal<{ key: string; km: number } | null>(null);
  protected readonly progress = computed(() => {
    const b = this.baseline();
    if (!b || b.km <= 0.05) return 0;
    return Math.round(Math.min(1, Math.max(0, 1 - this.remainingKm() / b.km)) * 100);
  });

  protected readonly markers = computed<MapMarker[]>(() => {
    const c = this.me();
    if (!c) return [];
    const out: MapMarker[] = [{ id: 'me', lat: c.lat, lng: c.lng, icon: 'bike', tone: 'accent', title: this.i18n.x('Posisimu', 'Your position'), glide: true, pulse: c.status === 'enroute' }];
    for (const r of this.all()) {
      const p = r.kind === 'pickup' ? r.shipment.sender : r.shipment.receiver;
      out.push({ id: r.shipment.id, lat: p.lat, lng: p.lng, icon: r.kind === 'pickup' ? 'package-open' : 'map-pin', tone: r.kind === 'pickup' ? 'info' : 'warn', label: String(r.n), title: `${r.n}. ${r.shipment.id} ${r.name}` });
    }
    if (this.carried() > 0) out.push({ id: 'hub', lat: HUB_BY_ID[c.hub].lat, lng: HUB_BY_ID[c.hub].lng, icon: 'warehouse', tone: 'brand', title: this.i18n.x('Hub ' + this.labels.hub(c.hub), this.labels.hub(c.hub) + ' hub') });
    return out;
  });
  protected readonly lines = computed<MapLine[]>(() => {
    const c = this.me();
    if (!c) return [];
    const pts: [number, number][] = [[c.lat, c.lng]];
    for (const r of this.all()) {
      const p = r.kind === 'pickup' ? r.shipment.sender : r.shipment.receiver;
      pts.push([p.lat, p.lng]);
    }
    return pts.length > 1 ? [{ id: 'route', points: pts, tone: 'brand', dashed: true }] : [];
  });
  /** Refit only when the set of stops changes, not on every position tick. */
  protected readonly fitKey = computed(() => this.all().map((r) => r.shipment.id).join(',') + this.carried());

  constructor() {
    effect(() => {
      const c = this.me();
      const key = c && c.status === 'enroute' && c.targetId ? c.targetId : '';
      untracked(() => {
        if (!key) return this.baseline.set(null);
        if (this.baseline()?.key !== key) this.baseline.set({ key, km: this.remainingKm() });
      });
    });
  }

  private sla(s: Shipment, now: number): { tone: 'bad' | 'warn' | 'neutral'; text: string } {
    const left = Math.round((s.slaAt - now) / MIN);
    if (left < 0) return { tone: 'bad', text: this.i18n.x('Terlambat ' + this.i18n.duration(-left), 'Late by ' + this.i18n.duration(-left)) };
    if (left < 120) return { tone: 'warn', text: this.i18n.x('Batas ' + this.i18n.duration(left) + ' lagi', this.i18n.duration(left) + ' to SLA') };
    return { tone: 'neutral', text: 'SLA ' + this.i18n.clock(s.slaAt) };
  }

  protected endShift(id: string): void {
    this.store.setDuty(id, false);
  }

  protected drop(id: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    const n = this.store.dropAtHub(id);
    this.toast.show(this.i18n.x(`${n} paket disetor ke hub`, `${n} parcels dropped at the hub`));
    this.busy.set(false);
  }
}

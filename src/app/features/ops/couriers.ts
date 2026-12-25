import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUBS } from '../../core/data/hubs';
import { loadOf, orderedTasks, vehicleOf } from '../../core/domain/dispatch';
import { dayStart } from '../../core/domain/ops';
import { shiftOf } from '../../core/domain/simulation';
import { CourierStatus, HubId, VehicleKind } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { LajuMap, MapLine, MapMarker } from '../../shared/components/laju-map';
import { Modal } from '../../shared/components/modal';
import { StatCard } from '../../shared/components/stat-card';
import { Switch, courierMarkerTone, courierTone, vehicleIcon } from './ops-ui';

const STATUSES: CourierStatus[] = ['idle', 'enroute', 'service', 'break', 'offline'];
const KINDS: VehicleKind[] = ['motor', 'van'];

@Component({
  selector: 'app-couriers',
  imports: [RouterLink, Icon, Avatar, EmptyState, Modal, LajuMap, Switch, StatCard],
  host: { class: 'mx-auto block max-w-7xl' },
  template: `
    <header>
      <h1 class="text-2xl sm:text-3xl">{{ i18n.x('Kurir', 'Couriers') }}</h1>
      <p class="mt-1 text-sm text-muted">{{ i18n.x('Daftar kurir, beban kerja, dan kinerja hari ini.', 'Courier roster, workload and performance today.') }}</p>
    </header>

    <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <app-stat [label]="i18n.x('Kurir', 'Couriers')" [value]="store.couriers().length" icon="users" />
      <app-stat [label]="i18n.x('Bertugas', 'On duty')" [value]="onDuty()" icon="activity" tone="ok" />
      <app-stat [label]="i18n.x('Terkirim hari ini', 'Delivered today')" [value]="i18n.num(deliveredTotalToday())" icon="package-check" tone="info" />
      <app-stat [label]="i18n.x('COD di tangan', 'COD on hand')" [value]="i18n.idrShort(codTotal())" icon="banknote" tone="warn" />
    </div>

    <section class="card mt-4" [attr.aria-label]="i18n.x('Daftar kurir', 'Courier list')">
      <form class="grid gap-3 border-b border-line p-3 sm:grid-cols-2 lg:grid-cols-4" (submit)="$event.preventDefault()" role="search">
        <div><label class="label" for="c-q">{{ i18n.x('Cari', 'Search') }}</label><input id="c-q" type="search" class="field" [value]="q()" (input)="q.set($any($event.target).value)" [placeholder]="i18n.x('Nama atau plat', 'Name or plate')" /></div>
        <div>
          <label class="label" for="c-hub">Hub</label>
          <select id="c-hub" class="field" [value]="hub()" (change)="hub.set($any($event.target).value)">
            <option value="">{{ i18n.x('Semua hub', 'All hubs') }}</option>
            @for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }
          </select>
        </div>
        <div>
          <label class="label" for="c-st">Status</label>
          <select id="c-st" class="field" [value]="status()" (change)="status.set($any($event.target).value)">
            <option value="">{{ i18n.x('Semua status', 'All statuses') }}</option>
            @for (s of statuses; track s) { <option [value]="s">{{ labels.courierStatus(s) }}</option> }
          </select>
        </div>
        <div>
          <label class="label" for="c-vk">{{ i18n.x('Kendaraan', 'Vehicle') }}</label>
          <select id="c-vk" class="field" [value]="kind()" (change)="kind.set($any($event.target).value)">
            <option value="">{{ i18n.x('Semua kendaraan', 'All vehicles') }}</option>
            @for (k of kinds; track k) { <option [value]="k">{{ labels.vehicleKind(k) }}</option> }
          </select>
        </div>
      </form>

      @if (rows().length) {
        <div class="relative overflow-x-auto">
          <table class="tbl">
            <caption class="sr-only">{{ i18n.x('Kurir', 'Couriers') }}</caption>
            <thead>
              <tr>
                <th scope="col">{{ i18n.x('Nama', 'Name') }}</th><th scope="col">Hub</th><th scope="col">{{ i18n.x('Kendaraan', 'Vehicle') }}</th><th scope="col">Status</th>
                <th scope="col">{{ i18n.x('Muatan', 'Load') }}</th><th scope="col" class="!text-end">{{ i18n.x('Hari ini', 'Today') }}</th><th scope="col" class="!text-end">Total</th>
                <th scope="col" class="!text-end">Rating</th><th scope="col" class="!text-end">COD</th><th scope="col">{{ i18n.x('Shift', 'Shift') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.c.id) {
                <tr>
                  <td>
                    <button type="button" class="flex items-center gap-2.5 text-start font-bold text-brand hover:underline" (click)="selected.set(r.c.id)">
                      <app-avatar [name]="r.c.name" [hue]="r.c.hue" [size]="30" />{{ r.c.name }}
                    </button>
                  </td>
                  <td>{{ labels.hub(r.c.hub) }}</td>
                  <td class="whitespace-nowrap"><span class="inline-flex items-center gap-1.5"><app-icon [name]="vIcon(r.kind)" [size]="14" class="text-muted" />{{ r.kind ? labels.vehicleKind(r.kind) : '' }} · {{ r.plate }}</span></td>
                  <td><span [class]="'chip-' + tone(r.c.status)">{{ labels.courierStatus(r.c.status) }}</span></td>
                  <td class="whitespace-nowrap tabular-nums">{{ r.tasks }} {{ i18n.x('tugas', 'tasks') }} · {{ i18n.kg(r.kg) }} / {{ i18n.kg(r.cap) }}</td>
                  <td class="text-end tabular-nums">{{ r.today }}</td>
                  <td class="text-end tabular-nums">{{ i18n.num(r.c.deliveredTotal) }}</td>
                  <td class="text-end tabular-nums"><span class="inline-flex items-center gap-1"><app-icon name="star" [size]="12" class="text-warn" />{{ r.c.rating.toFixed(1) }}</span></td>
                  <td class="whitespace-nowrap text-end tabular-nums">{{ i18n.idr(r.c.codOnHand) }}</td>
                  <td class="whitespace-nowrap tabular-nums">{{ r.shift }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <app-empty icon="users" [title]="i18n.x('Tidak ada kurir yang cocok', 'No couriers match')" [hint]="i18n.x('Ubah atau kosongkan filter.', 'Change or clear the filters.')" />
      }
    </section>

    <app-modal [open]="!!sel()" [title]="sel()?.c?.name ?? ''" size="lg" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="selected.set(null)">
      @if (sel(); as d) {
        <div class="flex flex-wrap items-center gap-3">
          <app-avatar [name]="d.c.name" [hue]="d.c.hue" [size]="48" />
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2 font-bold"><span [class]="'chip-' + tone(d.c.status)">{{ labels.courierStatus(d.c.status) }}</span>{{ labels.hub(d.c.hub) }}</p>
            <p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              <span class="inline-flex items-center gap-1.5"><app-icon name="phone" [size]="14" /><a [href]="'tel:' + d.c.phone" class="font-semibold text-ink hover:underline">{{ d.c.phone }}</a></span>
              <span class="inline-flex items-center gap-1.5"><app-icon [name]="vIcon(d.kind)" [size]="14" />{{ d.kind ? labels.vehicleKind(d.kind) : '' }} {{ d.plate }}</span>
              <span class="inline-flex items-center gap-1.5"><app-icon name="clock" [size]="14" />{{ i18n.x('Shift', 'Shift') }} {{ d.shift }}</span>
            </p>
          </div>
        </div>
        <p class="mt-1 text-xs text-muted">{{ i18n.x('Nomor telepon fiktif.', 'Fictional phone number.') }}</p>

        <div class="mt-3 rounded-xl bg-sunken p-3">
          <app-switch [label]="i18n.x('Bertugas', 'On duty')" [checked]="d.c.status !== 'offline'" [disabled]="d.c.manual" [attr.aria-describedby]="d.c.manual ? 'duty-note' : null" (checkedChange)="duty(d.c.id, $event)" />
          @if (d.c.manual) { <p id="duty-note" class="mt-1 text-xs text-muted">{{ i18n.x('Kurir ini sedang dikendalikan lewat aplikasi kurir (Anda masuk sebagai kurir), jadi status tugas diatur dari sana.', 'This courier is driven from the courier app (you are signed in as them), so duty status is controlled there.') }}</p> }
        </div>

        <h3 class="mt-4 text-sm">{{ i18n.x('Tugas berurutan', 'Tasks in order') }}</h3>
        @if (d.tasks.length) {
          <ol class="mt-2 space-y-1.5">
            @for (t of d.tasks; track t.shipment.id; let i = $index) {
              <li class="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-sm">
                <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-extrabold text-brand">{{ i + 1 }}</span>
                <span [class]="t.kind === 'pickup' ? 'chip-info' : 'chip-warn'">{{ t.kind === 'pickup' ? i18n.x('Jemput', 'Pickup') : i18n.x('Antar', 'Deliver') }}</span>
                <a [routerLink]="['/ops/pesanan', t.shipment.id]" class="mono flex-1 font-bold text-brand hover:underline">{{ t.shipment.id }}</a>
                <span class="text-xs text-muted">{{ i18n.km(t.km) }}</span>
              </li>
            }
          </ol>
        } @else {
          <p class="mt-2 rounded-xl border border-dashed border-line px-3 py-4 text-center text-sm text-muted">{{ i18n.x('Tidak ada tugas aktif.', 'No active tasks.') }}</p>
        }

        <app-map class="mt-4 h-64" [markers]="d.markers" [lines]="d.lines" [fitKey]="d.c.id" [label]="i18n.x('Peta rute kurir', 'Courier route map')" />
        <dl class="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div class="rounded-xl bg-sunken p-2"><dt class="text-muted">{{ i18n.x('Hari ini', 'Today') }}</dt><dd class="text-base font-extrabold">{{ d.today }}</dd></div>
          <div class="rounded-xl bg-sunken p-2"><dt class="text-muted">Rating</dt><dd class="text-base font-extrabold">{{ d.c.rating.toFixed(1) }}</dd></div>
          <div class="rounded-xl bg-sunken p-2"><dt class="text-muted">COD</dt><dd class="text-base font-extrabold">{{ i18n.idrShort(d.c.codOnHand) }}</dd></div>
        </dl>
      }
    </app-modal>
  `,
})
export default class Couriers {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly toast = inject(ToastService);
  protected readonly hubs = HUBS;
  protected readonly statuses = STATUSES;
  protected readonly kinds = KINDS;
  protected readonly tone = courierTone;
  protected readonly vIcon = vehicleIcon;

  protected readonly q = signal('');
  protected readonly hub = signal<HubId | ''>('');
  protected readonly status = signal<CourierStatus | ''>('');
  protected readonly kind = signal<VehicleKind | ''>('');
  protected readonly selected = signal<string | null>(null);

  private readonly todayCount = computed(() => {
    const from = dayStart(this.store.clock());
    const m = new Map<string, number>();
    for (const s of this.store.shipments()) {
      if (s.status === 'delivered' && s.pod && s.pod.at >= from && s.deliveryCourierId) m.set(s.deliveryCourierId, (m.get(s.deliveryCourierId) ?? 0) + 1);
    }
    return m;
  });

  protected readonly onDuty = computed(() => this.store.couriers().filter((c) => c.status !== 'offline').length);
  protected readonly deliveredTotalToday = computed(() => [...this.todayCount().values()].reduce((a, b) => a + b, 0));
  protected readonly codTotal = computed(() => this.store.couriers().reduce((a, c) => a + c.codOnHand, 0));

  private shift(c: Parameters<typeof shiftOf>[0]): string {
    const [a, b] = shiftOf(c);
    return `${String(a).padStart(2, '0')}:00–${String(b).padStart(2, '0')}:00`;
  }

  protected readonly rows = computed(() => {
    const w = this.store.world();
    const term = this.q().trim().toLowerCase();
    const today = this.todayCount();
    return w.couriers
      .map((c) => {
        const v = vehicleOf(w, c);
        const load = loadOf(w, c.id);
        return { c, kind: v?.kind, plate: v?.plate ?? '', tasks: load.pickups.length + load.deliveries.length + load.carried.length, kg: load.weightKg, cap: v?.capacityKg ?? 0, today: today.get(c.id) ?? 0, shift: this.shift(c) };
      })
      .filter((r) => (!this.hub() || r.c.hub === this.hub()) && (!this.status() || r.c.status === this.status()) && (!this.kind() || r.kind === this.kind()) && (!term || `${r.c.name} ${r.plate}`.toLowerCase().includes(term)))
      .sort((a, b) => a.c.hub.localeCompare(b.c.hub) || a.c.name.localeCompare(b.c.name));
  });

  protected readonly sel = computed(() => {
    const c = this.store.courier(this.selected());
    if (!c) return null;
    const w = this.store.world();
    const v = vehicleOf(w, c);
    const tasks = orderedTasks(w, c);
    const markers: MapMarker[] = [{ id: 'me', lat: c.lat, lng: c.lng, icon: vehicleIcon(v?.kind), tone: courierMarkerTone(c), pulse: c.status === 'enroute', title: c.name }];
    tasks.forEach((t, i) => {
      const p = t.kind === 'pickup' ? t.shipment.sender : t.shipment.receiver;
      markers.push({ id: t.shipment.id, lat: p.lat, lng: p.lng, icon: t.kind === 'pickup' ? 'package-open' : 'map-pin', tone: t.kind === 'pickup' ? 'info' : 'accent', label: String(i + 1), title: `${i + 1}. ${t.shipment.id}` });
    });
    const pts: [number, number][] = [[c.lat, c.lng], ...tasks.map((t) => [(t.kind === 'pickup' ? t.shipment.sender : t.shipment.receiver).lat, (t.kind === 'pickup' ? t.shipment.sender : t.shipment.receiver).lng] as [number, number])];
    const lines: MapLine[] = pts.length > 1 ? [{ id: 'route', points: pts, tone: 'brand', dashed: true }] : [];
    return { c, kind: v?.kind, plate: v?.plate ?? '', tasks, markers, lines, today: this.todayCount().get(c.id) ?? 0, shift: this.shift(c) };
  });

  protected duty(id: string, on: boolean): void {
    const c = this.store.courier(id);
    if (!c) return;
    if (c.manual) {
      this.toast.show(this.i18n.x('Kurir ini dikendalikan lewat aplikasi kurir.', 'This courier is driven from the courier app.'), 'info');
      return;
    }
    this.store.setDuty(id, on);
    this.toast.show(on ? this.i18n.x(`${c.name} kini bertugas`, `${c.name} is now on duty`) : this.i18n.x(`${c.name} tidak bertugas`, `${c.name} is off duty`));
  }
}

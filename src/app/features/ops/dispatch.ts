import { CdkDrag, CdkDragEnd, CdkDragHandle, CdkDragMove, CdkDragPreview } from '@angular/cdk/drag-drop';
import { Component, computed, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUBS } from '../../core/data/hubs';
import { orderedTasks, loadOf, vehicleOf } from '../../core/domain/dispatch';
import { OpError } from '../../core/domain/ops';
import { HubId, Shipment } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { DispatchAssign } from './dispatch-assign';
import { DropVerdict, QItem, autoAssignAll, isLocked, isReady, verdicts } from './dispatch-calc';
import { Switch, courierTone, slaMinutes, vehicleIcon } from './ops-ui';

@Component({
  selector: 'app-dispatch',
  imports: [CdkDrag, CdkDragHandle, CdkDragPreview, RouterLink, Icon, Avatar, EmptyState, Switch, DispatchAssign],
  host: { class: 'mx-auto block max-w-[100rem]' },
  template: `
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl sm:text-3xl">Dispatch</h1>
        <p class="mt-1 text-sm text-muted">{{ i18n.x('Seret kartu paket ke kurir, atau pakai tombol Tugaskan.', 'Drag a parcel card onto a courier, or use the Assign button.') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <app-switch [label]="i18n.x('Dispatch otomatis', 'Auto-dispatch')" [checked]="store.settings().autoDispatch" (checkedChange)="store.setSettings({ autoDispatch: $event })" />
        <button type="button" class="btn-primary" [disabled]="!readyCount()" (click)="assignAll()"><app-icon name="zap" [size]="16" />{{ i18n.x('Tugaskan semua otomatis', 'Auto-assign all') }} ({{ readyCount() }})</button>
      </div>
    </header>

    <section class="mt-4" [attr.aria-label]="i18n.x('Filter hub', 'Hub filter')">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" class="btn-sm rounded-full border px-3 py-1 text-xs font-bold" [class]="hubs().size === 0 ? 'border-brand bg-brand text-brand-on' : 'border-line bg-surface text-ink hover:bg-sunken'" [attr.aria-pressed]="hubs().size === 0" (click)="hubs.set(new())">{{ i18n.x('Semua hub', 'All hubs') }}</button>
        @for (h of hubChips(); track h.id) {
          <button type="button" class="rounded-full border px-3 py-1 text-xs font-bold" [class]="hubs().has(h.id) ? 'border-brand bg-brand text-brand-on' : 'border-line bg-surface text-ink hover:bg-sunken'" [attr.aria-pressed]="hubs().has(h.id)" (click)="toggleHub(h.id)">
            {{ labels.hub(h.id) }}@if (h.n) { <span class="ms-1 opacity-80">({{ h.n }})</span> }
          </button>
        }
      </div>
    </section>

    <div class="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.35fr)]">
      @for (q of queues(); track q.kind) {
        <section class="card flex min-w-0 flex-col" [attr.aria-labelledby]="'q-' + q.kind">
          <div class="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 [id]="'q-' + q.kind" class="flex items-center gap-2 text-base"><app-icon [name]="q.kind === 'pickup' ? 'package-open' : 'package-check'" [size]="18" />{{ q.kind === 'pickup' ? i18n.x('Antrean jemput', 'Pickup queue') : i18n.x('Antrean antar', 'Delivery queue') }}</h2>
            <span class="chip-neutral" aria-live="polite">{{ q.items.length }}</span>
          </div>
          <ul class="max-h-[34rem] flex-1 space-y-2 overflow-y-auto p-3 xl:max-h-[calc(100dvh-15rem)]" [attr.aria-label]="q.kind === 'pickup' ? i18n.x('Daftar antrean jemput', 'Pickup queue list') : i18n.x('Daftar antrean antar', 'Delivery queue list')">
            @for (it of q.items; track it.s.id) {
              <li class="rounded-xl border bg-surface p-3 shadow-card" [class]="it.locked ? 'border-dashed border-info' : 'border-line'" cdkDrag [cdkDragDisabled]="it.locked" [cdkDragData]="it.s.id" (cdkDragStarted)="start(it.s.id, q.kind)" (cdkDragMoved)="moved($event)" (cdkDragEnded)="ended($event)">
                <div *cdkDragPreview class="w-60 rounded-xl border-2 border-brand bg-surface p-3 text-sm font-bold shadow-2xl"><span class="mono">{{ it.s.id }}</span> · {{ it.city }}</div>
                <div class="flex items-start gap-2">
                  <span cdkDragHandle class="mt-0.5 shrink-0 cursor-grab touch-none text-muted" aria-hidden="true"><app-icon name="grip-vertical" [size]="18" /></span>
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <a [routerLink]="['/ops/pesanan', it.s.id]" class="mono text-sm font-extrabold text-brand underline-offset-2 hover:underline">{{ it.s.id }}</a>
                      <span class="chip-brand">{{ labels.service(it.s.service) }}</span>
                      @if (it.s.codIdr) { <span class="chip-warn"><app-icon name="banknote" [size]="12" />COD {{ i18n.idrShort(it.s.codIdr) }}</span> }
                    </div>
                    <p class="mt-1 flex items-center gap-1.5 text-sm"><app-icon name="map-pin" [size]="13" class="text-muted" />{{ it.city }}<span class="text-muted">· {{ labels.hub(it.s.sender.hub) }} → {{ labels.hub(it.s.receiver.hub) }}</span></p>
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <span class="chip-neutral"><app-icon name="scale" [size]="12" />{{ i18n.kg(it.s.parcel.weightKg) }}</span>
                      <span [class]="'chip-' + sla(it.s).tone"><app-icon name="timer" [size]="12" />{{ sla(it.s).text }}</span>
                      @if (it.locked) { <span class="chip-info"><app-icon name="calendar-clock" [size]="12" />{{ i18n.x('Tidak sebelum ', 'Not before ') }}{{ i18n.shortDate(it.s.notBefore!) }} {{ i18n.clock(it.s.notBefore!) }}</span> }
                      @else if (!it.ready) { <span class="chip-neutral"><app-icon name="hourglass" [size]="12" />{{ i18n.x('Siap ', 'Ready ') }}{{ i18n.rel(it.s.readyAt, store.clock()) }}</span> }
                    </div>
                  </div>
                </div>
                <div class="mt-2 flex justify-end">
                  <button type="button" class="btn-ghost btn-sm" [disabled]="it.locked" [attr.aria-label]="i18n.x('Tugaskan… ' + it.s.id, 'Assign… ' + it.s.id)" (click)="assigning.set({ id: it.s.id, kind: q.kind })"><app-icon name="users" [size]="14" />{{ i18n.x('Tugaskan…', 'Assign…') }}</button>
                </div>
              </li>
            } @empty {
              <li><app-empty icon="check-check" [title]="i18n.x('Antrean kosong', 'Queue is empty')" [hint]="hubs().size ? i18n.x('Tidak ada paket di hub terpilih.', 'No parcels in the selected hubs.') : i18n.x('Semua paket sudah ditugaskan.', 'Every parcel is assigned.')" /></li>
            }
          </ul>
        </section>
      }

      <section class="min-w-0 space-y-3 lg:col-span-2 xl:col-span-1" [attr.aria-labelledby]="'lanes-h'">
        <div class="flex items-center justify-between gap-2">
          <h2 id="lanes-h" class="flex items-center gap-2 text-base"><app-icon name="users" [size]="18" />{{ i18n.x('Kurir', 'Couriers') }}</h2>
          <span class="chip-neutral">{{ laneCount() }}</span>
        </div>
        <p class="sr-only" aria-live="assertive">{{ announce() }}</p>
        @for (g of groups(); track g.hub) {
          <div class="card">
            <h3 class="flex items-center gap-2 border-b border-line px-4 py-2.5 text-sm"><app-icon name="warehouse" [size]="15" />{{ labels.hub(g.hub) }}<span class="chip-neutral ms-auto">{{ g.lanes.length }}</span></h3>
            <ul class="grid gap-2 p-3 md:grid-cols-2 xl:grid-cols-1" [attr.aria-label]="i18n.x('Kurir ' + labels.hub(g.hub), 'Couriers ' + labels.hub(g.hub))">
              @for (l of g.lanes; track l.c.id) {
                <li class="rounded-xl border-2 p-3 transition-colors" [attr.data-lane]="l.c.id" [class]="laneClass(l.c.id)">
                  <div class="flex items-center gap-2.5">
                    <app-avatar [name]="l.c.name" [hue]="l.c.hue" [size]="34" />
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-sm font-extrabold">{{ l.c.name }}</p>
                      <p class="flex items-center gap-1 text-xs text-muted"><app-icon [name]="vIcon(l.kind)" [size]="12" />{{ l.kind ? labels.vehicleKind(l.kind) : '' }} {{ l.plate }}</p>
                    </div>
                    <span [class]="'chip-' + tone(l.c.status)">{{ labels.courierStatus(l.c.status) }}</span>
                  </div>
                  <div class="mt-2.5">
                    <div class="flex justify-between text-xs text-muted"><span>{{ i18n.x('Muatan', 'Load') }}</span><span class="tabular-nums">{{ i18n.kg(l.kg) }} / {{ i18n.kg(l.cap) }}</span></div>
                    <div class="mt-1 h-2 overflow-hidden rounded-full bg-sunken" role="img" [attr.aria-label]="i18n.x('Muatan ', 'Load ') + Math.round(l.pct) + '%'"><span class="block h-full rounded-full" [style.width.%]="l.pct" [style.background]="l.pct > 85 ? 'rgb(var(--bad))' : l.pct > 60 ? 'rgb(var(--warn))' : 'rgb(var(--ok))'"></span></div>
                  </div>
                  <p class="mt-2 flex flex-wrap gap-1.5 text-xs">
                    <span class="chip-neutral">{{ i18n.x('Jemput', 'Pickup') }} {{ l.pickups }}</span>
                    <span class="chip-neutral">{{ i18n.x('Antar', 'Deliver') }} {{ l.deliveries }}</span>
                    <span class="chip-neutral">{{ i18n.x('Dibawa', 'Carried') }} {{ l.carried }}</span>
                  </p>
                  @if (hint(l.c.id); as h) { <p class="mt-2 flex items-start gap-1.5 text-xs font-bold" [class]="h.ok ? 'text-ok' : 'text-bad'"><app-icon [name]="h.ok ? 'circle-check' : 'circle-x'" [size]="14" />{{ h.text }}</p> }
                  @if (l.tasks.length) {
                    <ol class="mt-2 space-y-1 border-t border-line pt-2" [attr.aria-label]="i18n.x('Tugas ' + l.c.name, 'Tasks of ' + l.c.name)">
                      @for (t of l.tasks; track t.shipment.id) {
                        <li class="flex items-center gap-2 text-xs">
                          <app-icon [name]="t.kind === 'pickup' ? 'package-open' : 'package-check'" [size]="13" class="text-muted" />
                          <a [routerLink]="['/ops/pesanan', t.shipment.id]" class="mono min-w-0 flex-1 truncate font-bold text-brand hover:underline">{{ t.shipment.id }}</a>
                          <span class="text-muted">{{ i18n.km(t.km) }}</span>
                          <button type="button" class="btn-ghost btn-sm !min-h-8 !px-2" [attr.aria-label]="i18n.x('Lepas ', 'Unassign ') + t.shipment.id" (click)="unassign(t.shipment.id)"><app-icon name="undo-2" [size]="13" />{{ i18n.x('Lepas', 'Unassign') }}</button>
                        </li>
                      }
                    </ol>
                  }
                </li>
              }
            </ul>
          </div>
        } @empty {
          <div class="card"><app-empty icon="users" [title]="i18n.x('Tidak ada kurir di hub terpilih', 'No couriers in the selected hubs')" /></div>
        }
      </section>
    </div>

    <app-dispatch-assign [item]="assigning()" (picked)="assignFromModal($event)" (closed)="assigning.set(null)" />
  `,
})
export default class Dispatch {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly toast = inject(ToastService);
  protected readonly Math = Math;
  protected readonly tone = courierTone;
  protected readonly vIcon = vehicleIcon;

  /** Selected hubs; empty means all. Starts with the hubs that have waiting parcels. */
  protected readonly hubs = signal<Set<HubId>>(new Set());
  protected readonly assigning = signal<QItem | null>(null);
  protected readonly announce = signal('');
  private readonly dragging = signal<QItem | null>(null);
  private readonly hover = signal<string | null>(null);

  constructor() {
    const first = untracked(() => new Set<HubId>([...this.store.pickupQueue().map((s) => s.sender.hub), ...this.store.deliveryQueue().map((s) => s.receiver.hub)]));
    // Only preselect when a subset is waiting; with everything waiting "all" is the same thing.
    if (first.size < HUBS.length) this.hubs.set(first);
  }

  protected new = () => new Set<HubId>();
  protected toggleHub(id: HubId): void {
    this.hubs.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  }

  private inHubs = (h: HubId) => !this.hubs().size || this.hubs().has(h);

  protected readonly hubChips = computed(() => {
    const n = new Map<HubId, number>();
    for (const s of this.store.pickupQueue()) n.set(s.sender.hub, (n.get(s.sender.hub) ?? 0) + 1);
    for (const s of this.store.deliveryQueue()) n.set(s.receiver.hub, (n.get(s.receiver.hub) ?? 0) + 1);
    return HUBS.map((h) => ({ id: h.id, n: n.get(h.id) ?? 0 }));
  });

  protected readonly queues = computed(() => {
    const w = this.store.world();
    const make = (list: Shipment[], kind: 'pickup' | 'delivery') =>
      list
        .filter((s) => this.inHubs(kind === 'pickup' ? s.sender.hub : s.receiver.hub))
        .sort((a, b) => a.slaAt - b.slaAt)
        .map((s) => ({ s, locked: isLocked(w, s), ready: isReady(w, s), city: this.labels.hub(kind === 'pickup' ? s.sender.hub : s.receiver.hub) }));
    return [
      { kind: 'pickup' as const, items: make(this.store.pickupQueue(), 'pickup') },
      { kind: 'delivery' as const, items: make(this.store.deliveryQueue(), 'delivery') },
    ];
  });

  protected readonly readyCount = computed(() => {
    const w = this.store.world();
    return [...this.store.pickupQueue(), ...this.store.deliveryQueue()].filter((s) => isReady(w, s)).length;
  });

  protected readonly groups = computed(() => {
    const w = this.store.world();
    const by = new Map<HubId, ReturnType<Dispatch['lane']>[]>();
    for (const c of [...w.couriers].sort((a, b) => a.name.localeCompare(b.name))) {
      if (!this.inHubs(c.hub)) continue;
      by.set(c.hub, [...(by.get(c.hub) ?? []), this.lane(c)]);
    }
    return HUBS.filter((h) => by.has(h.id)).map((h) => ({ hub: h.id, lanes: by.get(h.id)! }));
  });
  protected readonly laneCount = computed(() => this.groups().reduce((n, g) => n + g.lanes.length, 0));

  private lane(c: ReturnType<WorldStore['couriers']>[number]) {
    const w = this.store.world();
    const v = vehicleOf(w, c);
    const load = loadOf(w, c.id);
    const cap = v?.capacityKg ?? 0;
    return { c, kind: v?.kind, plate: v?.plate ?? '', kg: load.weightKg, cap, pct: cap ? Math.min(100, (load.weightKg / cap) * 100) : 0, pickups: load.pickups.length, deliveries: load.deliveries.length, carried: load.carried.length, tasks: orderedTasks(w, c) };
  }

  protected sla(s: Shipment): { text: string; tone: 'bad' | 'warn' | 'neutral' } {
    const m = slaMinutes(s, this.store.clock());
    if (m < 0) return { text: this.i18n.x('Terlambat ', 'Late ') + this.i18n.duration(-m), tone: 'bad' };
    return { text: 'SLA ' + this.i18n.duration(m), tone: m < 180 ? 'warn' : 'neutral' };
  }

  // ---------- drag ----------

  private readonly verdictMap = computed(() => {
    const d = this.dragging();
    const s = d ? this.store.shipment(d.id) : undefined;
    return d && s ? verdicts(this.store.world(), s, d.kind) : null;
  });

  protected laneClass(id: string): string {
    const v = this.verdictMap()?.get(id);
    if (!v) return 'border-line bg-surface';
    const hot = this.hover() === id;
    if (v.ok) return hot ? 'border-ok bg-ok-soft ring-2 ring-ok' : 'border-dashed border-ok bg-surface';
    return hot ? 'border-bad bg-bad-soft' : 'border-dashed border-line bg-sunken opacity-70';
  }

  protected hint(id: string): { ok: boolean; text: string } | null {
    const v = this.verdictMap()?.get(id);
    if (!v) return null;
    return v.ok ? { ok: true, text: this.i18n.x('Lepas di sini untuk menugaskan', 'Drop here to assign') } : { ok: false, text: this.why(v) };
  }

  protected start(id: string, kind: 'pickup' | 'delivery'): void {
    this.dragging.set({ id, kind });
  }

  protected moved(e: CdkDragMove): void {
    const x = e.pointerPosition.x - window.scrollX;
    const y = e.pointerPosition.y - window.scrollY;
    const lane = document.elementsFromPoint(x, y).find((el) => el.hasAttribute('data-lane'));
    this.hover.set(lane?.getAttribute('data-lane') ?? null);
  }

  protected ended(e: CdkDragEnd): void {
    const target = this.hover();
    const item = this.dragging();
    this.dragging.set(null);
    this.hover.set(null);
    e.source.reset();
    if (!target || !item) return;
    this.assign(item, target);
  }

  // ---------- actions ----------

  protected assign(item: QItem, courierId: string): void {
    const s = this.store.shipment(item.id);
    const c = this.store.courier(courierId);
    if (!s || !c) return;
    const v = verdicts(this.store.world(), s, item.kind).get(courierId);
    if (v && !v.ok) {
      const text = `${c.name}: ${this.why(v)}`;
      this.toast.show(text, 'bad');
      this.announce.set(text);
      return;
    }
    const err = item.kind === 'pickup' ? this.store.assignPickup(s.id, courierId) : this.store.assignDelivery(s.id, courierId);
    if (err) {
      this.toast.show(this.errText(err), 'bad');
      return;
    }
    const text = this.i18n.x(`${s.id} ditugaskan ke ${c.name}`, `${s.id} assigned to ${c.name}`);
    this.toast.show(text);
    this.announce.set(text);
  }

  protected assignFromModal(courierId: string): void {
    const it = this.assigning();
    if (it) this.assign(it, courierId);
    this.assigning.set(null);
  }

  protected assignAll(): void {
    const r = this.store.mutate((w) => autoAssignAll(w));
    this.toast.show(
      this.i18n.x(`${r.assigned} paket ditugaskan${r.skipped ? `, ${r.skipped} belum ada kurir yang cocok` : ''}`, `${r.assigned} parcels assigned${r.skipped ? `, ${r.skipped} had no suitable courier` : ''}`),
      r.assigned ? 'ok' : 'info',
    );
  }

  protected unassign(id: string): void {
    const err = this.store.unassign(id);
    this.toast.show(err ? this.errText(err) : this.i18n.x(`${id} kembali ke antrean`, `${id} is back in the queue`), err ? 'bad' : 'ok');
  }

  private errText(e: OpError): string {
    const x = this.i18n.x.bind(this.i18n);
    return { 'not-found': x('Data tidak ditemukan', 'Not found'), 'bad-status': x('Status paket sudah berubah', 'The parcel status has changed'), 'no-courier': x('Kurir tidak tersedia', 'No courier available'), 'wrong-hub': x('Kurir berada di hub lain', 'Courier belongs to another hub'), busy: x('Kurir sudah di lokasi, tidak bisa dilepas', 'Courier is already at the stop, cannot unassign') }[e];
  }

  private why(v: Extract<DropVerdict, { ok: false }>): string {
    const x = this.i18n.x.bind(this.i18n);
    switch (v.why) {
      case 'motor': return x(`Motor hanya membawa sampai ${v.kg} kg dan tidak untuk Cargo`, `A motorbike carries up to ${v.kg} kg and no Cargo`);
      case 'capacity': return x(`Sisa muatan hanya ${this.i18n.kg(v.kg ?? 0)}`, `Only ${this.i18n.kg(v.kg ?? 0)} of capacity left`);
      case 'tasks': return x('Kurir sudah memegang 12 tugas', 'Courier already holds 12 tasks');
      case 'offline': return x('Kurir sedang tidak bertugas', 'Courier is off duty');
      case 'hub': return x('Kurir berada di hub lain', 'Courier belongs to another hub');
      default: return x('Paket belum boleh diantar', 'Parcel cannot go out yet');
    }
  }
}

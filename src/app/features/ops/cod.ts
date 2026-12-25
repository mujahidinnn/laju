import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayStart } from '../../core/domain/ops';
import { Shipment } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { Modal } from '../../shared/components/modal';
import { Pager } from '../../shared/components/pager';
import { StatCard } from '../../shared/components/stat-card';

@Component({
  selector: 'app-cod',
  imports: [RouterLink, Icon, Avatar, EmptyState, Modal, Pager, StatCard],
  host: { class: 'mx-auto block max-w-6xl' },
  template: `
    <header>
      <h1 class="text-2xl sm:text-3xl">{{ i18n.x('COD dan setoran', 'COD and deposits') }}</h1>
      <p class="mt-1 text-sm text-muted">{{ i18n.x('Uang tunai hasil COD yang masih dipegang kurir dan riwayat setorannya. Simulator menyetor otomatis di akhir shift.', 'Cash-on-delivery money still held by couriers and its deposit history. The simulator deposits automatically at the end of a shift.') }}</p>
    </header>

    <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <app-stat [label]="i18n.x('Belum disetor', 'Outstanding')" [value]="i18n.idr(outstandingTotal())" icon="hand-coins" tone="warn" />
      <app-stat [label]="i18n.x('Kurir menunggu setor', 'Couriers to settle')" [value]="rows().length" icon="users" />
      <app-stat [label]="i18n.x('Disetor hari ini', 'Settled today')" [value]="i18n.idr(settledToday().amount)" icon="wallet" tone="ok" />
      <app-stat [label]="i18n.x('Setoran hari ini', 'Deposits today')" [value]="settledToday().count" icon="receipt" tone="info" />
    </div>

    <section class="mt-6" aria-labelledby="out-h">
      <h2 id="out-h" class="text-lg">{{ i18n.x('Belum disetor', 'Outstanding') }}</h2>
      @if (rows().length) {
        <ul class="mt-3 grid gap-3 lg:grid-cols-2">
          @for (r of rows(); track r.c.id) {
            <li class="card card-pad">
              <div class="flex flex-wrap items-center gap-3">
                <app-avatar [name]="r.c.name" [hue]="r.c.hue" [size]="40" />
                <div class="min-w-0 flex-1">
                  <p class="truncate font-extrabold">{{ r.c.name }}</p>
                  <p class="text-xs text-muted">{{ labels.hub(r.c.hub) }} · {{ i18n.plural(r.items.length, 'paket COD', 'COD parcel', 'COD parcels') }}</p>
                </div>
                <p class="text-lg font-extrabold tabular-nums">{{ i18n.idr(r.amount) }}</p>
              </div>
              <details class="mt-3 rounded-xl bg-sunken px-3 py-2 text-sm">
                <summary class="cursor-pointer font-bold">{{ i18n.x('Lihat paket', 'View parcels') }}<span class="sr-only"> {{ r.c.name }}</span></summary>
                <ul class="mt-2 space-y-1">
                  @for (s of r.items; track s.id) {
                    <li class="flex items-center justify-between gap-2"><a [routerLink]="['/ops/pesanan', s.id]" class="mono font-bold text-brand hover:underline">{{ s.id }}</a><span class="tabular-nums">{{ i18n.idr(s.codIdr) }}</span></li>
                  }
                </ul>
              </details>
              <div class="mt-3 flex justify-end"><button type="button" class="btn-primary btn-sm" [attr.aria-label]="i18n.x('Setor ' + r.c.name, 'Settle ' + r.c.name)" (click)="confirm.set(r.c.id)"><app-icon name="check-check" [size]="14" />{{ i18n.x('Setor', 'Settle') }}</button></div>
            </li>
          }
        </ul>
      } @else {
        <div class="card mt-3"><app-empty icon="hand-coins" [title]="i18n.x('Semua COD sudah disetor', 'All COD is settled')" [hint]="i18n.x('Uang COD baru muncul di sini setelah kurir menyelesaikan pengantaran COD.', 'COD cash shows up here once couriers complete COD deliveries.')" /></div>
      }
    </section>

    <section class="card mt-6" aria-labelledby="hist-h">
      <h2 id="hist-h" class="border-b border-line px-4 py-3 text-lg">{{ i18n.x('Riwayat setoran', 'Deposit history') }}</h2>
      @if (history().length) {
        <div class="relative overflow-x-auto">
          <table class="tbl">
            <caption class="sr-only">{{ i18n.x('Riwayat setoran COD', 'COD deposit history') }}</caption>
            <thead><tr><th scope="col">ID</th><th scope="col">{{ i18n.x('Waktu', 'Time') }}</th><th scope="col">{{ i18n.x('Kurir', 'Courier') }}</th><th scope="col" class="!text-end">{{ i18n.x('Paket', 'Parcels') }}</th><th scope="col" class="!text-end">{{ i18n.x('Jumlah', 'Amount') }}</th><th scope="col"><span class="sr-only">{{ i18n.x('Rincian', 'Details') }}</span></th></tr></thead>
            <tbody>
              @for (h of paged(); track h.st.id) {
                <tr>
                  <td class="mono font-bold">{{ h.st.id }}</td>
                  <td class="whitespace-nowrap">{{ i18n.dateTime(h.st.at) }}</td>
                  <td>{{ h.name }}</td>
                  <td class="text-end tabular-nums">{{ h.st.shipmentIds.length }}</td>
                  <td class="whitespace-nowrap text-end font-bold tabular-nums">{{ i18n.idr(h.st.amount) }}</td>
                  <td class="text-end"><button type="button" class="btn-ghost btn-sm" [attr.aria-expanded]="open().has(h.st.id)" [attr.aria-controls]="'st-' + h.st.id" [attr.aria-label]="i18n.x('Paket ', 'Parcels ') + h.st.id" (click)="toggle(h.st.id)"><app-icon [name]="open().has(h.st.id) ? 'chevron-up' : 'chevron-down'" [size]="14" />{{ i18n.x('Paket', 'Parcels') }}</button></td>
                </tr>
                @if (open().has(h.st.id)) {
                  <tr [id]="'st-' + h.st.id"><td colspan="6" class="bg-sunken/60">
                    <ul class="flex flex-wrap gap-x-4 gap-y-1 py-1">
                      @for (id of h.st.shipmentIds; track id) { <li><a [routerLink]="['/ops/pesanan', id]" class="mono text-xs font-bold text-brand hover:underline">{{ id }}</a></li> }
                    </ul>
                  </td></tr>
                }
              }
            </tbody>
          </table>
        </div>
        <app-pager [total]="history().length" [pageSize]="10" [(page)]="page" />
      } @else {
        <app-empty icon="receipt" [title]="i18n.x('Belum ada setoran', 'No deposits yet')" />
      }
    </section>

    <app-modal [open]="!!target()" [title]="i18n.x('Setor COD', 'Settle COD')" size="md" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="confirm.set(null)">
      @if (target(); as t) {
        <p class="text-sm">{{ i18n.x('Terima setoran tunai dari', 'Accept the cash deposit from') }} <strong>{{ t.c.name }}</strong>:</p>
        <p class="mt-2 text-3xl font-extrabold tabular-nums">{{ i18n.idr(t.amount) }}</p>
        <ul class="mt-3 max-h-48 space-y-1 overflow-y-auto rounded-xl bg-sunken p-3 text-sm" [attr.aria-label]="i18n.x('Paket yang disetor', 'Parcels being settled')">
          @for (s of t.items; track s.id) { <li class="flex justify-between gap-2"><span class="mono font-bold">{{ s.id }}</span><span class="tabular-nums">{{ i18n.idr(s.codIdr) }}</span></li> }
        </ul>
      }
      <ng-container footer>
        <button type="button" class="btn-ghost" (click)="confirm.set(null)">{{ i18n.x('Batal', 'Cancel') }}</button>
        <button type="button" class="btn-primary" (click)="settle()">{{ i18n.x('Konfirmasi setoran', 'Confirm deposit') }}</button>
      </ng-container>
    </app-modal>
  `,
})
export default class Cod {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly toast = inject(ToastService);
  protected readonly confirm = signal<string | null>(null);
  protected readonly open = signal<Set<string>>(new Set());
  protected readonly page = signal(1);

  protected readonly rows = computed(() => {
    const by = new Map<string, Shipment[]>();
    for (const s of this.store.shipments()) {
      if (s.status === 'delivered' && s.codIdr > 0 && !s.codSettled && s.deliveryCourierId) by.set(s.deliveryCourierId, [...(by.get(s.deliveryCourierId) ?? []), s]);
    }
    return this.store
      .couriers()
      .filter((c) => by.has(c.id))
      .map((c) => ({ c, items: by.get(c.id)!, amount: by.get(c.id)!.reduce((n, s) => n + s.codIdr, 0) }))
      .sort((a, b) => b.amount - a.amount);
  });
  protected readonly outstandingTotal = computed(() => this.rows().reduce((n, r) => n + r.amount, 0));
  protected readonly target = computed(() => this.rows().find((r) => r.c.id === this.confirm()) ?? null);
  protected readonly history = computed(() => this.store.settlements().map((st) => ({ st, name: this.store.courier(st.courierId)?.name ?? st.courierId })));
  protected readonly paged = computed(() => this.history().slice((this.page() - 1) * 10, this.page() * 10));
  protected readonly settledToday = computed(() => {
    const from = dayStart(this.store.clock());
    const today = this.store.settlements().filter((s) => s.at >= from);
    return { amount: today.reduce((n, s) => n + s.amount, 0), count: today.length };
  });

  protected toggle(id: string): void {
    this.open.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  }

  protected settle(): void {
    const id = this.confirm();
    this.confirm.set(null);
    if (!id) return;
    const st = this.store.settle(id);
    const name = this.store.courier(id)?.name ?? id;
    this.toast.show(st ? this.i18n.x(`Setoran ${this.i18n.idr(st.amount)} dari ${name} dicatat (${st.id})`, `Deposit of ${this.i18n.idr(st.amount)} from ${name} recorded (${st.id})`) : this.i18n.x('Tidak ada COD yang perlu disetor.', 'Nothing to settle.'), st ? 'ok' : 'info');
  }
}

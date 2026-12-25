import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Settlement } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { SessionService } from '../../core/services/session.service';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { Modal } from '../../shared/components/modal';
import { StatCard } from '../../shared/components/stat-card';
import { DoneKind, todayDone } from './courier-utils';

@Component({
  selector: 'app-summary',
  imports: [RouterLink, Icon, Modal, StatCard, EmptyState],
  template: `
    @if (me(); as c) {
      <h1 class="text-2xl">{{ i18n.x('Ringkasan hari ini', 'Today’s summary') }}</h1>
      <p class="text-sm text-muted">{{ i18n.date(store.clock()) }}</p>

      <div class="mt-3 grid grid-cols-2 gap-3">
        <app-stat [label]="i18n.x('Terkirim', 'Delivered')" [value]="count('delivered')" icon="package-check" tone="ok" />
        <app-stat [label]="i18n.x('Gagal antar', 'Failed')" [value]="count('failed')" icon="package-x" tone="bad" />
        <app-stat [label]="i18n.x('Dijemput', 'Picked up')" [value]="count('pickup')" icon="package-open" tone="info" />
        <app-stat [label]="i18n.x('Tingkat sukses', 'Success rate')" [value]="rate()" [hint]="i18n.x('terkirim dari semua percobaan antar', 'delivered out of all delivery attempts')" icon="trending-up" tone="brand" />
      </div>

      <section class="card card-pad mt-4" aria-labelledby="cod-h">
        <h2 id="cod-h" class="text-base">{{ i18n.x('COD di tanganmu', 'COD on hand') }}</h2>
        <p class="mt-1 text-3xl font-extrabold tabular-nums" aria-live="polite">{{ i18n.idr(c.codOnHand) }}</p>
        <p class="text-sm text-muted">{{ i18n.x('Uang tunai dari paket COD yang sudah kamu antar dan belum disetor.', 'Cash from COD parcels you delivered and have not deposited yet.') }}</p>
        <button type="button" class="btn-accent mt-3 w-full" [disabled]="c.codOnHand <= 0" (click)="confirmOpen.set(true)"><app-icon name="hand-coins" [size]="18" />{{ i18n.x('Setor COD', 'Deposit COD') }}</button>
        @if (receipt(); as r) {
          <p class="mt-3 flex items-start gap-2 rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok" role="status"><app-icon name="receipt" [size]="16" class="mt-0.5" /><span>{{ i18n.x('Setoran terakhir ', 'Last deposit ') }}<span class="mono font-extrabold">{{ r.id }}</span> · {{ i18n.idr(r.amount) }} · {{ i18n.plural(r.shipmentIds.length, 'paket', 'parcel', 'parcels') }} · {{ i18n.time(r.at) }}</span></p>
        }
      </section>

      <section class="mt-4" aria-labelledby="done-h">
        <h2 id="done-h" class="mb-2 text-base">{{ i18n.x('Tugas selesai hari ini', 'Completed today') }}</h2>
        @if (done().length === 0) {
          <div class="card"><app-empty [title]="i18n.x('Belum ada tugas selesai', 'Nothing completed yet')" [hint]="i18n.x('Penjemputan dan pengantaran yang kamu selesaikan muncul di sini.', 'Pickups and deliveries you finish show up here.')" icon="clipboard-check" /></div>
        } @else {
          <ul class="card divide-y divide-line">
            @for (d of done(); track d.shipment.id + d.kind + d.at) {
              <li class="flex items-center gap-3 px-4 py-3">
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl" [class]="d.kind === 'failed' ? 'bg-bad-soft text-bad' : d.kind === 'delivered' ? 'bg-ok-soft text-ok' : 'bg-info-soft text-info'"><app-icon [name]="d.kind === 'failed' ? 'package-x' : d.kind === 'delivered' ? 'package-check' : 'package-open'" [size]="18" /></span>
                <div class="min-w-0 flex-1">
                  <p class="truncate font-bold">{{ d.kind === 'pickup' ? d.shipment.sender.name : d.shipment.receiver.name }}</p>
                  <p class="mono truncate text-xs text-muted">{{ d.shipment.id }}</p>
                </div>
                <div class="text-end">
                  <span [class]="d.kind === 'failed' ? 'chip-bad' : d.kind === 'delivered' ? 'chip-ok' : 'chip-info'">{{ kindLabel(d.kind) }}</span>
                  <p class="mt-1 text-xs text-muted">{{ i18n.clock(d.at) }}</p>
                </div>
              </li>
            }
          </ul>
        }
      </section>

      @if (latest(); as l) {
        <section class="card card-pad mt-4" aria-labelledby="cust-h">
          <h2 id="cust-h" class="text-base">{{ i18n.x('Yang dilihat pelanggan', 'What the customer sees') }}</h2>
          <p class="text-sm text-muted">{{ i18n.x('Bukti serah terima paket terakhirmu langsung muncul di halaman lacak publik.', 'The proof of delivery for your latest parcel shows up on the public tracking page right away.') }}</p>
          <a [routerLink]="['/lacak', l.shipment.id]" target="_blank" rel="noopener" class="btn-ghost mt-3 w-full"><app-icon name="eye" [size]="16" />{{ i18n.x('Buka halaman lacak ', 'Open tracking page ') }}<span class="mono">{{ l.shipment.id }}</span></a>
        </section>
      }

      <app-modal [open]="confirmOpen()" [title]="i18n.x('Setor COD?', 'Deposit COD?')" size="sm" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="confirmOpen.set(false)">
        <p>{{ i18n.x('Kamu akan menyetor ', 'You are about to deposit ') }}<strong>{{ i18n.idr(c.codOnHand) }}</strong>{{ i18n.x(' ke kasir hub. Operator melihat setoran ini di halaman COD.', ' to the hub cashier. The operator sees this deposit on the COD page.') }}</p>
        <div footer class="contents">
          <button type="button" class="btn-ghost" (click)="confirmOpen.set(false)">{{ i18n.x('Batal', 'Cancel') }}</button>
          <button type="button" class="btn-accent" [disabled]="busy()" (click)="deposit(c.id)">{{ i18n.x('Ya, setor sekarang', 'Yes, deposit now') }}</button>
        </div>
      </app-modal>
    }
  `,
})
export default class Summary {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  protected readonly confirmOpen = signal(false);
  protected readonly busy = signal(false);
  private readonly justDeposited = signal<Settlement | null>(null);

  protected readonly me = computed(() => this.store.courier(this.session.courierId()));
  protected readonly done = computed(() => {
    const c = this.me();
    return c ? todayDone(this.store.world(), c.id) : [];
  });
  protected readonly count = (k: DoneKind) => this.done().filter((d) => d.kind === k).length;
  protected readonly rate = computed(() => {
    const ok = this.count('delivered');
    const all = ok + this.count('failed');
    return all ? `${Math.round((ok / all) * 100)}%` : '–';
  });
  protected readonly latest = computed(() => this.done().find((d) => d.kind === 'delivered'));
  /** The newest deposit this courier made today, so the receipt survives leaving the page. */
  protected readonly receipt = computed(() => {
    const c = this.me();
    return this.justDeposited() ?? (c ? this.store.settlements().find((s) => s.courierId === c.id && s.at >= this.store.clock() - 24 * 60 * 60_000) : undefined) ?? null;
  });

  protected kindLabel(k: DoneKind): string {
    return k === 'delivered' ? this.i18n.x('Terkirim', 'Delivered') : k === 'failed' ? this.i18n.x('Gagal', 'Failed') : this.i18n.x('Dijemput', 'Picked up');
  }

  protected deposit(courierId: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    const s = this.store.settle(courierId);
    this.confirmOpen.set(false);
    if (s) {
      this.justDeposited.set(s);
      this.toast.show(this.i18n.x(`Setoran ${s.id} tercatat: ${this.i18n.idr(s.amount)}`, `Deposit ${s.id} recorded: ${this.i18n.idr(s.amount)}`));
    } else this.toast.show(this.i18n.x('Tidak ada COD yang bisa disetor.', 'There is no COD to deposit.'), 'info');
    this.busy.set(false);
  }
}

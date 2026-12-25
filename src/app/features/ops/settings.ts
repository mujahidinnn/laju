import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { createShipment } from '../../core/domain/ops';
import { isNight, randomOrder } from '../../core/domain/simulation';
import { PROMOS } from '../../core/domain/tariff';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { SessionService } from '../../core/services/session.service';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { Modal } from '../../shared/components/modal';
import { Switch } from './ops-ui';
import { TariffEditor } from './tariff-editor';

const SPEEDS = [0, 1, 3, 10, 30];
const KEY = 'laju.world.v1';

@Component({
  selector: 'app-settings',
  imports: [Icon, Modal, Switch, TariffEditor],
  host: { class: 'mx-auto block max-w-6xl' },
  template: `
    <header>
      <h1 class="text-2xl sm:text-3xl">{{ i18n.x('Pengaturan', 'Settings') }}</h1>
      <p class="mt-1 text-sm text-muted">{{ i18n.x('Simulasi, tarif, data demo, dan kode promo.', 'Simulation, tariffs, demo data and promo codes.') }}</p>
    </header>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card card-pad" aria-labelledby="set-sim">
        <h2 id="set-sim" class="flex items-center gap-2 text-lg"><app-icon name="gauge" [size]="18" />{{ i18n.x('Simulasi', 'Simulation') }}</h2>
        <p class="label mt-4" id="speed-l">{{ i18n.x('Kecepatan (menit simulasi per detik)', 'Speed (sim minutes per second)') }}</p>
        <div class="flex flex-wrap gap-2" role="group" aria-labelledby="speed-l">
          @for (s of speeds; track s) {
            <button type="button" class="min-h-10 min-w-12 rounded-xl border px-3 text-sm font-extrabold" [class]="speed() === s ? 'border-brand bg-brand text-brand-on' : 'border-line bg-surface hover:bg-sunken'" [attr.aria-pressed]="speed() === s" (click)="store.setSettings({ speed: s })">{{ s ? s + '×' : i18n.x('Jeda', 'Pause') }}</button>
          }
        </div>
        <div class="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          <app-switch [label]="i18n.x('Pesanan masuk otomatis', 'Automatic incoming orders')" [checked]="store.settings().autoOrders" (checkedChange)="store.setSettings({ autoOrders: $event })" />
          <app-switch [label]="i18n.x('Dispatch otomatis', 'Auto-dispatch')" [checked]="store.settings().autoDispatch" (checkedChange)="store.setSettings({ autoDispatch: $event })" />
        </div>
        <button type="button" class="btn-ghost mt-4" (click)="spawn()"><app-icon name="plus" [size]="16" />{{ i18n.x('Buat 5 pesanan acak sekarang', 'Create 5 random orders now') }}</button>
        <p class="mt-4 flex items-start gap-2 rounded-xl bg-sunken px-3 py-2 text-xs text-muted"><app-icon name="moon" [size]="14" class="mt-0.5 shrink-0 text-info" /><span>{{ i18n.x('Antara 22:00 dan 06:00 WIB jaringan tidur, jadi jam simulasi dipercepat 10× supaya demo tetap hidup.', 'Between 22:00 and 06:00 WIB the network sleeps, so the simulated clock is fast-forwarded 10× to keep the demo lively.') }}@if (night()) { <strong class="text-info"> {{ i18n.x('Sekarang sedang malam.', 'It is night now.') }}</strong> }</span></p>
      </section>

      <section class="card card-pad" aria-labelledby="set-data">
        <h2 id="set-data" class="flex items-center gap-2 text-lg"><app-icon name="layers" [size]="18" />{{ i18n.x('Data dan sesi', 'Data and session') }}</h2>
        <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt class="text-muted">{{ i18n.x('Ukuran penyimpanan lokal', 'Local storage size') }}</dt><dd class="font-bold tabular-nums" data-testid="size">{{ size() }}</dd>
          <dt class="text-muted">{{ i18n.x('Pesanan / kurir / kendaraan', 'Orders / couriers / vehicles') }}</dt><dd class="font-bold tabular-nums">{{ store.shipments().length }} / {{ store.couriers().length }} / {{ store.vehicles().length }}</dd>
          <dt class="text-muted">{{ i18n.x('Jam simulasi', 'Sim clock') }}</dt><dd class="font-bold">{{ i18n.dateTime(store.clock()) }}</dd>
          <dt class="text-muted">{{ i18n.x('Peran sesi', 'Session role') }}</dt><dd class="font-bold">{{ i18n.x('Operator (demo)', 'Operator (demo)') }}</dd>
        </dl>
        <p class="mt-3 text-xs text-muted">{{ i18n.x('Semua data fiktif dan hanya tersimpan di peramban ini.', 'All data is fictional and stored only in this browser.') }}</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="btn-ghost" (click)="refreshSize()"><app-icon name="refresh-cw" [size]="16" />{{ i18n.x('Hitung ulang ukuran', 'Recalculate size') }}</button>
          <button type="button" class="btn-danger" (click)="confirmReset.set(true)"><app-icon name="trash-2" [size]="16" />{{ i18n.x('Reset data demo', 'Reset demo data') }}</button>
          <button type="button" class="btn-ghost" (click)="logout()"><app-icon name="log-out" [size]="16" />{{ i18n.x('Keluar', 'Sign out') }}</button>
        </div>
      </section>
    </div>

    <app-tariff-editor class="mt-4" />

    <section class="card mt-4" aria-labelledby="set-promo">
      <h2 id="set-promo" class="border-b border-line px-4 py-3 text-lg">{{ i18n.x('Kode promo', 'Promo codes') }}</h2>
      <div class="relative overflow-x-auto">
        <table class="tbl">
          <caption class="sr-only">{{ i18n.x('Daftar kode promo', 'Promo code list') }}</caption>
          <thead><tr><th scope="col">{{ i18n.x('Kode', 'Code') }}</th><th scope="col" class="text-end">{{ i18n.x('Diskon', 'Discount') }}</th><th scope="col" class="text-end">{{ i18n.x('Maks.', 'Cap') }}</th><th scope="col">{{ i18n.x('Berlaku untuk', 'Applies to') }}</th></tr></thead>
          <tbody>
            @for (p of promos; track p.code) {
              <tr><td class="mono font-bold">{{ p.code }}</td><td class="text-end tabular-nums">{{ p.rate * 100 }}%</td><td class="text-end tabular-nums">{{ i18n.idr(p.cap) }}</td><td>{{ p.only ? labels.service(p.only) : i18n.x('Semua layanan', 'All services') }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      <p class="px-4 py-3 text-xs text-muted">{{ i18n.x('Diskon dihitung dari biaya dasar + biaya berat. Kode dimasukkan saat membuat pesanan atau cek tarif.', 'The discount applies to base + weight charges. Enter a code when creating an order or checking rates.') }}</p>
    </section>

    <app-modal [open]="confirmReset()" [title]="i18n.x('Reset data demo?', 'Reset demo data?')" size="sm" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="confirmReset.set(false)">
      <p class="text-sm">{{ i18n.x('Semua pesanan, kurir, manifest, setoran, dan tarif kembali ke data awal. Tindakan ini tidak bisa dibatalkan.', 'All orders, couriers, manifests, deposits and tariffs go back to the initial data. This cannot be undone.') }}</p>
      <ng-container footer>
        <button type="button" class="btn-ghost" (click)="confirmReset.set(false)">{{ i18n.x('Batal', 'Cancel') }}</button>
        <button type="button" class="btn-danger" (click)="reset()">{{ i18n.x('Ya, reset', 'Yes, reset') }}</button>
      </ng-container>
    </app-modal>
  `,
})
export default class Settings {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly speeds = SPEEDS;
  protected readonly speed = computed(() => this.store.settings().speed);
  protected readonly night = computed(() => isNight(this.store.clock()));
  protected readonly promos = Object.entries(PROMOS).map(([code, p]) => ({ code, ...p }));
  protected readonly confirmReset = signal(false);
  private readonly bytes = signal(0);
  protected readonly size = computed(() => (this.bytes() < 1024 ? `${this.bytes()} B` : `${this.i18n.dec(this.bytes() / 1024)} KB`));

  constructor() {
    this.refreshSize();
  }

  private measure(): number {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? new Blob([raw]).size : 0;
    } catch {
      return 0;
    }
  }

  protected refreshSize(): void {
    this.store.saveNow();
    this.bytes.set(this.measure());
  }

  protected spawn(): void {
    const n = this.store.mutate((w, rng) => {
      let ok = 0;
      for (let i = 0; i < 5; i++) if (createShipment(w, randomOrder(rng), rng, 15)) ok++;
      return ok;
    });
    this.toast.show(n ? this.i18n.x(`${n} pesanan acak dibuat, masuk antrean dispatch.`, `${n} random orders created and added to the dispatch queue.`) : this.i18n.x('Tarif saat ini tidak mendukung rute acak, tidak ada pesanan dibuat.', 'Current tariffs do not cover the random routes, no orders created.'), n ? 'ok' : 'bad');
  }

  protected reset(): void {
    this.confirmReset.set(false);
    this.store.reset();
    this.refreshSize();
    this.toast.show(this.i18n.x('Data demo dikembalikan ke awal.', 'Demo data restored.'));
  }

  protected logout(): void {
    this.session.logout();
    this.router.navigateByUrl('/');
  }
}

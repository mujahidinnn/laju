import { Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { orderedTasks } from '../../core/domain/dispatch';
import { distanceKm } from '../../core/domain/geo';
import { FailReason } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { SessionService } from '../../core/services/session.service';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { etaMinutes, normalizeResi, telHref, waHref } from './courier-utils';
import { PausedNote } from './paused-note';
import { PhotoField } from './photo-field';
import { ResiScanner } from './resi-scanner';
import { Pod, PodForm } from './pod-form';

type Outcome = 'pickup' | 'delivered' | 'failed';

@Component({
  selector: 'app-task-detail',
  imports: [RouterLink, ReactiveFormsModule, Icon, PodForm, PausedNote, PhotoField, ResiScanner],
  template: `
    <a routerLink="/kurir/tugas" class="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-brand"><app-icon name="chevron-left" [size]="16" />{{ i18n.x('Semua tugas', 'All tasks') }}</a>

    @if (outcome(); as o) {
      <section class="card card-pad text-center" aria-live="polite">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-full" [class]="o === 'failed' ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok'"><app-icon [name]="o === 'failed' ? 'package-x' : 'package-check'" [size]="28" /></span>
        <h1 class="mt-3 text-xl">{{ o === 'pickup' ? i18n.x('Penjemputan selesai', 'Pickup confirmed') : o === 'delivered' ? i18n.x('Paket terkirim', 'Parcel delivered') : i18n.x('Gagal antar dilaporkan', 'Failed delivery reported') }}</h1>
        <p class="mono mt-1 text-sm text-muted">{{ resi() }}</p>
        <p class="mt-2 text-sm text-muted">
          @if (o === 'pickup') { {{ i18n.x('Bawa paket ke hub dan setor dari halaman tugas.', 'Take the parcel to the hub and drop it from the tasks page.') }} }
          @else if (o === 'delivered') { {{ i18n.x('Bukti serah terima sudah tersimpan dan tampil di halaman lacak pelanggan.', 'The proof of delivery is saved and visible on the customer tracking page.') }} }
          @else { {{ i18n.x('Paket kembali ke hub. Operator akan menjadwalkan ulang.', 'The parcel goes back to the hub. The operator will reschedule it.') }} }
        </p>
        <div class="mt-5 flex flex-col gap-2">
          @if (next(); as n) {
            <a [routerLink]="['/kurir/tugas', n.shipment.id]" class="btn-primary">{{ i18n.x('Tugas berikutnya: ', 'Next task: ') }}{{ n.kind === 'pickup' ? n.shipment.sender.name : n.shipment.receiver.name }}<app-icon name="chevron-right" [size]="16" /></a>
          }
          <a routerLink="/kurir/tugas" [class]="next() ? 'btn-ghost' : 'btn-primary'">{{ i18n.x('Kembali ke daftar tugas', 'Back to task list') }}</a>
          @if (o === 'delivered') { <a [routerLink]="['/lacak', resi()]" target="_blank" rel="noopener" class="btn-ghost"><app-icon name="eye" [size]="16" />{{ i18n.x('Lihat tampilan pelanggan', 'See what the customer sees') }}</a> }
        </div>
      </section>
    } @else if (!task() || !me()) {
      <section class="card card-pad text-center">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-warn-soft text-warn"><app-icon name="circle-alert" [size]="28" /></span>
        <h1 class="mt-3 text-xl">{{ i18n.x('Tugas tidak tersedia lagi', 'Task no longer available') }}</h1>
        <p class="mono mt-1 text-sm text-muted">{{ resi() }}</p>
        <p class="mt-2 text-sm text-muted">{{ i18n.x('Tugas ini sudah selesai, dibatalkan, atau dialihkan operator ke kurir lain. Tidak ada yang hilang: cek daftar tugasmu.', 'This task was finished, cancelled, or reassigned by the operator. Nothing is lost: check your task list.') }}</p>
        <a routerLink="/kurir/tugas" class="btn-primary mt-5">{{ i18n.x('Kembali ke daftar tugas', 'Back to task list') }}</a>
      </section>
    } @else {
      @let t = task()!;
      @let c = me()!;
      <div class="flex flex-wrap items-center gap-2">
        <span [class]="t.kind === 'pickup' ? 'chip-info' : 'chip-warn'">{{ t.kind === 'pickup' ? i18n.x('Jemput', 'Pickup') : i18n.x('Antar', 'Delivery') }}</span>
        <span class="chip-neutral">{{ labels.service(t.shipment.service) }}</span>
        @if (t.shipment.codIdr > 0) { <span class="chip-ok"><app-icon name="banknote" [size]="12" />COD {{ i18n.idr(t.shipment.codIdr) }}</span> }
      </div>
      <h1 class="mono mt-2 text-xl">{{ t.shipment.id }}</h1>
      <app-paused-note />

      <ol class="my-4 grid grid-cols-3 gap-2" [attr.aria-label]="i18n.x('Langkah tugas', 'Task steps')">
        @for (st of steps(); track st.n) {
          <li class="rounded-xl border px-2 py-2 text-center text-xs font-bold" [class]="st.n < step() ? 'border-ok/40 bg-ok-soft text-ok' : st.n === step() ? 'border-brand bg-brand-soft text-brand' : 'border-line text-muted'" [attr.aria-current]="st.n === step() ? 'step' : null">
            <span class="block text-base font-extrabold">{{ st.n < step() ? '✓' : st.n }}</span>{{ st.label }}
          </li>
        }
      </ol>

      <section class="card card-pad" [attr.aria-label]="t.kind === 'pickup' ? i18n.x('Pengirim', 'Sender') : i18n.x('Penerima', 'Recipient')">
        <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ t.kind === 'pickup' ? i18n.x('Pengirim', 'Sender') : i18n.x('Penerima', 'Recipient') }}</p>
        <p class="text-lg font-extrabold">{{ place().name }}</p>
        <p class="text-sm text-muted">{{ place().address }}</p>
        <p class="mt-2 text-sm font-semibold">{{ place().phone }}</p>
        <div class="mt-3 grid grid-cols-2 gap-2">
          <a [href]="tel(place().phone)" class="btn-ghost"><app-icon name="phone" [size]="16" />{{ i18n.x('Telepon', 'Call') }}</a>
          <a [href]="wa(place().phone)" target="_blank" rel="noopener" class="btn-ghost"><app-icon name="share-2" [size]="16" />WhatsApp</a>
        </div>
      </section>

      <section class="card card-pad mt-3" [attr.aria-label]="i18n.x('Paket', 'Parcel')">
        <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ i18n.x('Paket', 'Parcel') }}</p>
        <p class="font-bold">{{ t.shipment.parcel.description }}</p>
        <p class="text-sm text-muted">{{ labels.parcelKind(t.shipment.parcel.kind) }} · {{ i18n.kg(t.shipment.parcel.weightKg) }} · {{ t.shipment.parcel.lengthCm }}×{{ t.shipment.parcel.widthCm }}×{{ t.shipment.parcel.heightCm }} cm</p>
        @if (t.shipment.parcel.kind === 'fragile') {
          <p class="mt-2 flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm font-bold text-warn"><app-icon name="triangle-alert" [size]="16" />{{ i18n.x('Mudah pecah: tangani dengan hati-hati.', 'Fragile: handle with care.') }}</p>
        }
        @if (t.kind === 'delivery' && t.shipment.codIdr > 0) {
          <p class="mt-2 flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-sm font-bold text-accent"><app-icon name="banknote" [size]="16" />{{ i18n.x('Tagih tunai ', 'Collect cash ') }}{{ i18n.idr(t.shipment.codIdr) }}</p>
        }
      </section>

      @if (c.status === 'offline') {
        <p class="mt-3 flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn"><app-icon name="circle-alert" [size]="16" class="mt-0.5" />{{ i18n.x('Kamu sedang tidak bertugas. Mulai shift di halaman tugas sebelum memulai perjalanan.', 'You are off duty. Start your shift on the tasks page before starting a trip.') }}</p>
      }

      @if (stage() !== 'arrived') {
        <section class="card card-pad mt-3" aria-live="polite" [attr.aria-label]="i18n.x('Perjalanan', 'Trip')">
          @if (stage() === 'enroute') {
            <p class="font-extrabold">{{ i18n.x('Dalam perjalanan', 'On the way') }}</p>
            <p class="mt-1 text-2xl font-extrabold tabular-nums">{{ i18n.km(km()) }}</p>
            <p class="text-sm text-muted">{{ i18n.x('tersisa · ETA ', 'remaining · ETA ') }}{{ i18n.duration(eta()) }}</p>
            <div class="mt-3 h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" [attr.aria-valuenow]="progress()" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="i18n.x('Kemajuan perjalanan', 'Trip progress')"><div class="h-full rounded-full bg-brand transition-[width]" [style.width.%]="progress()"></div></div>
          } @else {
            <p class="font-extrabold">{{ i18n.x('Jarak dari posisimu', 'Distance from you') }}</p>
            <p class="mt-1 text-sm text-muted">{{ i18n.km(km()) }} · ETA {{ i18n.duration(eta()) }}</p>
            @if (c.targetId && c.targetId !== t.shipment.id) { <p class="mt-2 text-xs text-muted">{{ i18n.x('Kamu sedang menuju tugas lain; memulai di sini akan mengalihkan perjalananmu.', 'You are heading to another task; starting here will switch your trip.') }}</p> }
          }
        </section>
        <div class="h-24" aria-hidden="true"></div>
        <div class="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md border-t border-line bg-surface/95 px-4 py-3 backdrop-blur">
          @if (stage() === 'enroute') {
            <button type="button" class="btn-primary w-full" (click)="store.arrive(c.id)"><app-icon name="map-pin" [size]="18" />{{ i18n.x('Saya sudah tiba', 'I’ve arrived') }}</button>
          } @else {
            <button type="button" class="btn-primary w-full" [disabled]="c.status === 'offline'" (click)="start(c.id)"><app-icon name="navigation" [size]="18" />{{ i18n.x('Mulai perjalanan', 'Start trip') }}</button>
          }
        </div>
      } @else if (t.kind === 'delivery') {
        <app-pod-form [shipment]="t.shipment" [busy]="busy()" (delivered)="deliver($event)" (failed)="fail($event)" />
        <div class="h-24" aria-hidden="true"></div>
      } @else {
        <p class="mt-3 flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2 text-sm font-bold text-ok"><app-icon name="map-pin" [size]="16" />{{ i18n.x('Kamu di lokasi penjemputan.', 'You are at the pickup location.') }}</p>
        <form id="pickup-form" class="mt-4 space-y-4" [formGroup]="pickup" (ngSubmit)="confirmPickup()" novalidate>
          <div>
            <label class="label" for="pk-resi">{{ i18n.x('Verifikasi nomor resi pada paket', 'Verify the tracking number on the parcel') }}</label>
            <input id="pk-resi" class="field mono" formControlName="resi" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="LJ…" [attr.aria-invalid]="resiBad() ? 'true' : null" aria-describedby="pk-resi-err" />
            <p id="pk-resi-err" class="err" aria-live="polite">@if (resiBad()) { {{ i18n.x('Nomor resi tidak cocok dengan paket ini. Periksa label paket.', 'This tracking number does not match this parcel. Check the label.') }} }</p>
            <div class="mt-2"><app-resi-scanner (scanned)="onScanned($event)" /></div>
          </div>
          <div><app-photo-field fieldId="pk-photo" [label]="i18n.x('Foto paket (opsional)', 'Parcel photo (optional)')" [(photo)]="pickupPhoto" /></div>
          <div>
            <label class="label" for="pk-note">{{ i18n.x('Catatan (opsional)', 'Note (optional)') }}</label>
            <textarea id="pk-note" class="field" rows="3" maxlength="200" formControlName="note"></textarea>
          </div>
        </form>
        <div class="h-24" aria-hidden="true"></div>
        <div class="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md border-t border-line bg-surface/95 px-4 py-3 backdrop-blur">
          <button type="submit" form="pickup-form" class="btn-accent w-full" [disabled]="busy()"><app-icon name="circle-check" [size]="18" />{{ i18n.x('Konfirmasi penjemputan', 'Confirm pickup') }}</button>
        </div>
      }
    }
  `,
})
export default class TaskDetail {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  readonly resi = input('');
  protected readonly busy = signal(false);
  /** Set once the courier finishes the task here, because the shipment then leaves their task list. */
  protected readonly outcome = signal<Outcome | null>(null);
  protected readonly submitted = signal(false);

  protected readonly me = computed(() => this.store.courier(this.session.courierId()));
  private readonly shipment = computed(() => this.store.shipment(this.resi()));
  protected readonly task = computed(() => {
    const c = this.me();
    const s = this.shipment();
    if (!c || !s) return null;
    if (s.status === 'pickup-assigned' && s.pickupCourierId === c.id) return { kind: 'pickup' as const, shipment: s };
    if (s.status === 'out-for-delivery' && s.deliveryCourierId === c.id) return { kind: 'delivery' as const, shipment: s };
    return null;
  });
  protected readonly place = computed(() => {
    const t = this.task();
    return t ? (t.kind === 'pickup' ? t.shipment.sender : t.shipment.receiver) : { name: '', address: '', phone: '', lat: 0, lng: 0 };
  });
  protected readonly stage = computed<'idle' | 'enroute' | 'arrived'>(() => {
    const c = this.me();
    const t = this.task();
    if (!c || !t || c.targetId !== t.shipment.id) return 'idle';
    return c.status === 'enroute' ? 'enroute' : c.status === 'service' ? 'arrived' : 'idle';
  });
  protected readonly step = computed(() => ({ idle: 1, enroute: 2, arrived: 3 })[this.stage()]);
  protected readonly steps = computed(() => [
    { n: 1, label: this.i18n.x('Berangkat', 'Go') },
    { n: 2, label: this.i18n.x('Di lokasi', 'At location') },
    { n: 3, label: this.i18n.x('Konfirmasi', 'Confirm') },
  ]);

  protected readonly km = computed(() => {
    const c = this.me();
    return c ? distanceKm(c, this.place()) : 0;
  });
  protected readonly eta = computed(() => etaMinutes(this.km(), this.store.vehicle(this.me()?.vehicleId)?.kind));
  private readonly startKm = signal(0);
  protected readonly progress = computed(() => (this.startKm() > 0.05 ? Math.round(Math.min(1, Math.max(0, 1 - this.km() / this.startKm())) * 100) : 0));

  protected readonly next = computed(() => {
    const c = this.me();
    const id = this.resi().toUpperCase();
    return c ? orderedTasks(this.store.world(), c).find((t) => t.shipment.id !== id) : undefined;
  });

  protected readonly tel = telHref;
  protected readonly wa = waHref;

  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly pickup = this.fb.group({
    resi: ['', [Validators.required, (ctl: { value: string }) => (normalizeResi(ctl.value) === this.resi().toUpperCase() ? null : { mismatch: true })]],
    note: [''],
  });
  protected readonly pickupPhoto = signal('');
  protected onScanned(resi: string): void {
    this.pickup.controls.resi.setValue(resi);
    this.pickup.controls.resi.markAsDirty();
  }
  protected readonly resiBad = () => {
    const ctl = this.pickup.controls.resi;
    return ctl.invalid && (this.submitted() || (ctl.dirty && ctl.value.length >= this.resi().length)) ? true : null;
  };

  protected start(courierId: string): void {
    if (this.busy()) return;
    this.startKm.set(this.km());
    this.store.startTask(courierId, this.resi().toUpperCase());
  }

  protected confirmPickup(): void {
    if (this.busy()) return;
    this.submitted.set(true);
    this.pickup.markAllAsTouched();
    if (this.pickup.invalid) {
      queueMicrotask(() => document.getElementById('pk-resi')?.focus());
      return;
    }
    this.busy.set(true);
    this.store.finishPickup(this.resi().toUpperCase(), this.pickup.controls.note.value.trim() || undefined, this.pickupPhoto() || undefined);
    this.finish('pickup', this.i18n.x('Penjemputan dikonfirmasi', 'Pickup confirmed'));
  }

  protected deliver(pod: Pod): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.store.finishDelivery(this.resi().toUpperCase(), pod);
    this.finish('delivered', this.i18n.x('Pengantaran dikonfirmasi', 'Delivery confirmed'));
  }

  protected fail(e: { reason: FailReason; note?: string }): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.store.failDelivery(this.resi().toUpperCase(), e.reason, e.note);
    this.finish('failed', this.i18n.x('Gagal antar dilaporkan', 'Failed delivery reported'));
  }

  private finish(o: Outcome, text: string): void {
    this.outcome.set(o);
    this.toast.show(text, o === 'failed' ? 'info' : 'ok');
    this.busy.set(false);
  }
}

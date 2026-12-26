import { Component, DestroyRef, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUB_BY_ID } from '../../core/data/hubs';
import { HubId, Shipment } from '../../core/models/types';
import { HOUR, WIB } from '../../core/domain/ops';
import { canCancel } from '../../core/domain/status';
import { volumetricKg } from '../../core/domain/tariff';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { PageTitle } from '../../core/services/seo';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { EmptyState } from '../../shared/components/empty-state';
import { GeoPhoto } from '../../shared/components/geo-photo';
import { Icon } from '../../shared/components/icon';
import { LajuMap, MapLine, MapMarker } from '../../shared/components/laju-map';
import { Modal } from '../../shared/components/modal';
import { ShipmentLabel } from '../../shared/components/shipment-label';
import { SignatureView } from '../../shared/components/signature-view';
import { StatusChip } from '../../shared/components/status-chip';
import { Timeline } from '../../shared/components/timeline';
import { OrderCouriers } from './order-couriers';
import { slaState } from './order-filter';

type Dialog = 'cancel' | 'reschedule' | 'return' | null;

/** "2026-12-25T14:30" in Jakarta time for a sim timestamp. */
const toLocalInput = (ms: number) => new Date(ms + WIB).toISOString().slice(0, 16);
const fromLocalInput = (v: string) => Date.parse(v + ':00+07:00');

@Component({
  selector: 'app-order-detail',
  imports: [RouterLink, Icon, GeoPhoto, EmptyState, StatusChip, Timeline, LajuMap, Modal, SignatureView, ShipmentLabel, OrderCouriers],
  template: `
    <div class="no-print mx-auto max-w-7xl space-y-5">
      @if (s(); as s) {
        <nav [attr.aria-label]="i18n.x('Remah roti', 'Breadcrumb')" class="text-sm text-muted"><a routerLink="/ops/pesanan" class="font-semibold hover:underline">{{ i18n.x('Pesanan', 'Orders') }}</a> / <span class="mono">{{ s.id }}</span></nav>

        <header class="card card-pad">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <h1 class="flex flex-wrap items-center gap-2 text-2xl sm:text-3xl">
                <span class="mono break-all">{{ s.id }}</span>
                <button type="button" class="btn-ghost btn-sm" (click)="copy(s.id)" [attr.aria-label]="i18n.x('Salin nomor resi', 'Copy tracking number')"><app-icon name="copy" [size]="14" />{{ i18n.x('Salin', 'Copy') }}</button>
              </h1>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <app-status-chip [status]="s.status" />
                @switch (sla()) {
                  @case ('late') { <span class="chip-bad"><app-icon name="triangle-alert" [size]="12" />{{ i18n.x('Lewat SLA', 'Past SLA') }}</span> }
                  @case ('risk') { <span class="chip-warn"><app-icon name="timer" [size]="12" />{{ i18n.x('SLA segera habis', 'SLA at risk') }}</span> }
                }
                <span class="chip-neutral">{{ labels.service(s.service) }}</span>
                @if (s.codIdr > 0) { <span class="chip-warn">COD {{ i18n.idr(s.codIdr) }}</span> }
              </div>
              <p class="mt-2 text-sm text-muted">{{ labels.hub(s.sender.hub) }} → {{ labels.hub(s.receiver.hub) }} · {{ i18n.x('dibuat ', 'created ') }}{{ i18n.dateTime(s.createdAt) }} · SLA {{ i18n.dateTime(s.slaAt) }}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn-ghost" (click)="print()"><app-icon name="printer" [size]="16" />{{ i18n.x('Cetak label', 'Print label') }}</button>
              <a [routerLink]="['/lacak', s.id]" target="_blank" class="btn-ghost"><app-icon name="external-link" [size]="16" />{{ i18n.x('Buka halaman lacak publik', 'Open public tracking page') }}</a>
              @if (cancellable()) { <button type="button" class="btn-danger" (click)="open('cancel')"><app-icon name="circle-x" [size]="16" />{{ i18n.x('Batalkan pesanan', 'Cancel order') }}</button> }
            </div>
          </div>
        </header>

        @if (s.status === 'delivery-failed') {
          <section class="rounded-2xl border border-bad/40 bg-bad-soft p-4 sm:p-5" aria-labelledby="fail-h">
            <h2 id="fail-h" class="flex items-center gap-2 text-lg text-bad"><app-icon name="package-x" [size]="20" />{{ i18n.x('Pengantaran gagal', 'Delivery failed') }}</h2>
            @if (s.exception; as ex) {
              <dl class="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                <div><dt class="text-xs font-bold text-muted">{{ i18n.x('Alasan', 'Reason') }}</dt><dd class="font-bold">{{ labels.failReason(ex.reason) }}</dd></div>
                <div><dt class="text-xs font-bold text-muted">{{ i18n.x('Percobaan', 'Attempts') }}</dt><dd class="font-bold">{{ s.attempts }} / 3</dd></div>
                <div><dt class="text-xs font-bold text-muted">{{ i18n.x('Waktu', 'When') }}</dt><dd class="font-bold">{{ i18n.dateTime(ex.at) }}</dd></div>
                @if (ex.note) { <div class="sm:col-span-3"><dt class="text-xs font-bold text-muted">{{ i18n.x('Catatan kurir', 'Courier note') }}</dt><dd>“{{ ex.note }}”</dd></div> }
              </dl>
            }
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" class="btn-primary" (click)="open('reschedule')"><app-icon name="calendar-clock" [size]="16" />{{ i18n.x('Jadwalkan ulang', 'Reschedule') }}</button>
              <button type="button" class="btn-ghost" (click)="open('return')"><app-icon name="undo-2" [size]="16" />{{ i18n.x('Kembalikan ke pengirim', 'Return to sender') }}</button>
            </div>
          </section>
        }

        <div class="grid items-start gap-5 lg:grid-cols-[1fr_24rem]">
          <div class="space-y-5">
            <section class="card card-pad" aria-labelledby="map-h">
              <h2 id="map-h" class="mb-3 text-lg">{{ i18n.x('Peta', 'Map') }}</h2>
              <app-map class="h-72 sm:h-80" [markers]="markers()" [lines]="lines()" [fitKey]="s.id" [label]="i18n.x('Peta rute paket ' + s.id, 'Route map for parcel ' + s.id)" />
              @if (whereNow(); as w) { <p class="mt-2 text-sm text-muted"><app-icon name="navigation" [size]="14" class="me-1 align-middle" />{{ w }}</p> }
            </section>

            <section class="card card-pad" aria-labelledby="tl-h">
              <h2 id="tl-h" class="mb-4 text-lg">{{ i18n.x('Riwayat', 'Timeline') }}</h2>
              <app-timeline [shipment]="s" audience="ops" />
            </section>

            @if (s.pickupPhoto) {
              <section class="card card-pad" aria-labelledby="pk-photo-h">
                <h2 id="pk-photo-h" class="mb-3 flex items-center gap-2 text-lg"><app-icon name="camera" [size]="20" />{{ i18n.x('Foto saat penjemputan', 'Pickup photo') }}</h2>
                <img [src]="s.pickupPhoto" [alt]="i18n.x('Foto paket ' + s.id + ' saat dijemput kurir', 'Photo of parcel ' + s.id + ' taken at pickup')" class="max-h-56 w-full rounded-xl border border-line object-cover" />
              </section>
            }
            @if (s.pod; as pod) {
              <section class="card card-pad" aria-labelledby="pod-h">
                <h2 id="pod-h" class="mb-3 flex items-center gap-2 text-lg"><app-icon name="package-check" [size]="20" class="text-ok" />{{ i18n.x('Bukti serah terima', 'Proof of delivery') }}</h2>
                <div class="grid gap-4 sm:grid-cols-2">
                  <dl class="space-y-2 text-sm">
                    <div><dt class="text-xs font-bold text-muted">{{ i18n.x('Penerima', 'Received by') }}</dt><dd class="font-bold">{{ pod.recipient }}</dd></div>
                    <div><dt class="text-xs font-bold text-muted">{{ i18n.x('Hubungan', 'Relation') }}</dt><dd>{{ labels.relation(pod.relation) }}</dd></div>
                    <div><dt class="text-xs font-bold text-muted">{{ i18n.x('Waktu', 'Time') }}</dt><dd>{{ i18n.dateTime(pod.at) }}</dd></div>
                    @if (pod.codCollected) { <div><dt class="text-xs font-bold text-muted">{{ i18n.x('COD diterima', 'COD collected') }}</dt><dd class="font-bold">{{ i18n.idr(pod.codCollected) }}</dd></div> }
                  </dl>
                  <div class="space-y-3">
                    <app-signature [path]="pod.signature" [label]="i18n.x('Tanda tangan ' + pod.recipient, 'Signature of ' + pod.recipient)" />
                    @if (pod.photo) { <app-geo-photo [full]="true" [src]="pod.photo" [geo]="pod.geo" [at]="pod.at" [target]="s.receiver" [place]="s.receiver.address + ', ' + hubPlace(s.receiver.hub)" [courier]="courierName(s)" [alt]="i18n.x('Foto bukti serah terima paket ' + s.id, 'Proof of delivery photo for parcel ' + s.id)" /> }
                  </div>
                </div>
              </section>
            }
          </div>

          <div class="space-y-5">
            <app-order-couriers [shipment]="s" />

            @for (p of parties(s); track p.title) {
              <section class="card card-pad" [attr.aria-labelledby]="p.id">
                <h2 [id]="p.id" class="text-lg">{{ p.title }}</h2>
                <dl class="mt-2 space-y-1.5 text-sm">
                  <div><dt class="sr-only">{{ i18n.x('Nama', 'Name') }}</dt><dd class="font-bold">{{ p.party.name }}</dd></div>
                  <div><dt class="sr-only">{{ i18n.x('Ponsel', 'Mobile') }}</dt><dd class="text-muted"><app-icon name="phone" [size]="13" class="me-1 align-middle" />{{ p.party.phone }}</dd></div>
                  <div><dt class="sr-only">{{ i18n.x('Alamat', 'Address') }}</dt><dd>{{ p.party.address }}, {{ HUB[p.party.hub].city }}, {{ HUB[p.party.hub].province }}</dd></div>
                </dl>
              </section>
            }

            <section class="card card-pad" aria-labelledby="fee-h">
              <h2 id="fee-h" class="text-lg">{{ i18n.x('Paket dan biaya', 'Parcel and fees') }}</h2>
              <dl class="mt-2 space-y-1.5 text-sm">
                <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Isi', 'Contents') }}</dt><dd class="text-end font-semibold">{{ s.parcel.description }} ({{ labels.parcelKind(s.parcel.kind) }})</dd></div>
                <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Berat aktual', 'Actual weight') }}</dt><dd class="tabular-nums">{{ i18n.kg(s.parcel.weightKg) }}</dd></div>
                <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Dimensi', 'Dimensions') }}</dt><dd class="tabular-nums">{{ s.parcel.lengthCm }} × {{ s.parcel.widthCm }} × {{ s.parcel.heightCm }} cm</dd></div>
                <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Volumetrik', 'Volumetric') }}</dt><dd class="tabular-nums">{{ i18n.kg(vol(s)) }}</dd></div>
                <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Berat tertagih', 'Chargeable weight') }}</dt><dd class="font-bold tabular-nums">{{ i18n.kg(s.fee.chargeableKg) }}</dd></div>
                <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Nilai barang', 'Declared value') }}</dt><dd class="tabular-nums">{{ s.parcel.valueIdr ? i18n.idr(s.parcel.valueIdr) : '-' }}@if (s.parcel.insured) { <span class="chip-info ms-1">{{ i18n.x('Asuransi', 'Insured') }}</span> }</dd></div>
              </dl>
              <dl class="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Biaya dasar', 'Base fee') }}</dt><dd class="tabular-nums">{{ i18n.idr(s.fee.base) }}</dd></div>
                <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Berat', 'Weight') }}</dt><dd class="tabular-nums">{{ i18n.idr(s.fee.weight) }}</dd></div>
                <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Asuransi', 'Insurance') }}</dt><dd class="tabular-nums">{{ i18n.idr(s.fee.insurance) }}</dd></div>
                <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Biaya COD', 'COD fee') }}</dt><dd class="tabular-nums">{{ i18n.idr(s.fee.codFee) }}</dd></div>
                @if (s.fee.discount) { <div class="flex justify-between text-ok"><dt>{{ i18n.x('Diskon', 'Discount') }}</dt><dd class="tabular-nums">−{{ i18n.idr(s.fee.discount) }}</dd></div> }
                <div class="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total</dt><dd class="tabular-nums">{{ i18n.idr(s.fee.total) }}</dd></div>
              </dl>
            </section>

            @if (s.codIdr > 0) {
              <section class="card card-pad" aria-labelledby="cod-h">
                <h2 id="cod-h" class="text-lg">COD</h2>
                <p class="mt-1 text-2xl font-bold tabular-nums">{{ i18n.idr(s.codIdr) }}</p>
                <p class="mt-1">
                  @if (s.codSettled) { <span class="chip-ok">{{ i18n.x('Sudah disetor ke kantor', 'Settled with the office') }}</span> }
                  @else if (s.pod?.codCollected) { <span class="chip-warn">{{ i18n.x('Diterima kurir, belum disetor', 'Collected by courier, not yet deposited') }}</span> }
                  @else { <span class="chip-neutral">{{ i18n.x('Belum ditagih, dibayar saat paket tiba', 'Not collected yet, payable on delivery') }}</span> }
                </p>
              </section>
            }

            <section class="card card-pad" aria-labelledby="note-h">
              <h2 id="note-h" class="text-lg">{{ i18n.x('Catatan internal', 'Internal note') }}</h2>
              <label class="label mt-2" for="note-text">{{ i18n.x('Hanya terlihat oleh operator', 'Visible to operators only') }}</label>
              <textarea id="note-text" class="field" rows="3" maxlength="300" [value]="noteText()" (input)="noteText.set($any($event.target).value)"></textarea>
              <button type="button" class="btn-ghost btn-sm mt-2" [disabled]="noteText() === (s.note ?? '')" (click)="saveNote(s.id)"><app-icon name="save" [size]="14" />{{ i18n.x('Simpan catatan', 'Save note') }}</button>
            </section>
          </div>
        </div>

        <app-modal [open]="dialog() === 'cancel'" [title]="i18n.x('Batalkan pesanan ' + s.id + '?', 'Cancel order ' + s.id + '?')" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="dialog.set(null)">
          <p class="text-sm text-muted">{{ i18n.x('Pesanan yang dibatalkan tidak dapat dibuka lagi. Alasan bersifat opsional dan tampil di riwayat.', 'A cancelled order cannot be reopened. The reason is optional and appears in the timeline.') }}</p>
          <label class="label mt-3" for="cancel-reason">{{ i18n.x('Alasan (opsional)', 'Reason (optional)') }}</label>
          <textarea id="cancel-reason" class="field" rows="3" maxlength="200" [value]="reason()" (input)="reason.set($any($event.target).value)"></textarea>
          <button footer type="button" class="btn-ghost" (click)="dialog.set(null)">{{ i18n.x('Kembali', 'Keep order') }}</button>
          <button footer type="button" class="btn-danger" (click)="doCancel(s)">{{ i18n.x('Ya, batalkan', 'Yes, cancel order') }}</button>
        </app-modal>

        <app-modal [open]="dialog() === 'reschedule'" [title]="i18n.x('Jadwalkan ulang pengantaran', 'Reschedule delivery')" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="dialog.set(null)">
          <p class="text-sm text-muted">{{ i18n.x('Paket kembali ke antrean hub tujuan dan baru bisa ditugaskan setelah waktu ini (WIB).', 'The parcel returns to the destination hub queue and can be assigned only after this time (WIB).') }}</p>
          <label class="label mt-3" for="rs-at">{{ i18n.x('Waktu antar ulang', 'New delivery time') }}</label>
          <input id="rs-at" type="datetime-local" class="field" [value]="rsAt()" [attr.min]="minAt()" (input)="rsAt.set($any($event.target).value)" />
          @if (rsError()) { <p class="err" role="alert">{{ rsError() }}</p> }
          <button footer type="button" class="btn-ghost" (click)="dialog.set(null)">{{ i18n.x('Batal', 'Cancel') }}</button>
          <button footer type="button" class="btn-primary" (click)="doReschedule(s)">{{ i18n.x('Jadwalkan', 'Reschedule') }}</button>
        </app-modal>

        <app-modal [open]="dialog() === 'return'" [title]="i18n.x('Kembalikan ke pengirim?', 'Return to sender?')" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="dialog.set(null)">
          <p class="text-sm text-muted">{{ i18n.x('Paket ditandai dikembalikan ke ' + labels.hub(s.sender.hub) + '. Tindakan ini final.', 'The parcel is marked as returned to ' + labels.hub(s.sender.hub) + '. This is final.') }}</p>
          <button footer type="button" class="btn-ghost" (click)="dialog.set(null)">{{ i18n.x('Batal', 'Cancel') }}</button>
          <button footer type="button" class="btn-danger" (click)="doReturn(s)">{{ i18n.x('Ya, kembalikan', 'Yes, return it') }}</button>
        </app-modal>

        @if (printing()) { <div class="print-area hidden print:block"><app-label [shipment]="s" /></div> }
      } @else {
        <app-empty icon="package-search" [title]="i18n.x('Pesanan tidak ditemukan', 'Order not found')" [hint]="i18n.x('Nomor resi ' + (resi() ?? '') + ' tidak ada di data. Periksa kembali atau kembali ke daftar pesanan.', 'Tracking number ' + (resi() ?? '') + ' is not in the data. Check it or go back to the order list.')">
          <h1 class="sr-only">{{ i18n.x('Pesanan tidak ditemukan', 'Order not found') }}</h1>
          <a routerLink="/ops/pesanan" class="btn-primary mt-2"><app-icon name="arrow-left" [size]="16" />{{ i18n.x('Ke daftar pesanan', 'Back to orders') }}</a>
        </app-empty>
      }
    </div>
  `,
})
export default class OrderDetail {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  private readonly toast = inject(ToastService);
  private readonly title = inject(PageTitle);
  protected readonly HUB = HUB_BY_ID;

  readonly resi = input<string>();
  protected readonly s = computed(() => this.store.shipment(this.resi()));
  protected readonly sla = computed(() => (this.s() ? slaState(this.s()!, this.store.clock()) : null));
  protected readonly cancellable = computed(() => !!this.s() && canCancel(this.s()!.status));

  protected readonly dialog = signal<Dialog>(null);
  protected readonly reason = signal('');
  protected readonly rsAt = signal('');
  protected readonly rsError = signal('');
  protected readonly minAt = computed(() => toLocalInput(this.store.clock()));
  protected readonly noteText = linkedSignal(() => this.s()?.note ?? '');
  protected readonly printing = signal(false);

  constructor() {
    effect(() => {
      const id = this.s()?.id ?? this.resi();
      this.title.override.set(id ? this.i18n.x(`Pesanan ${id}`, `Order ${id}`) : null);
    });
    inject(DestroyRef).onDestroy(() => this.title.override.set(null));
  }

  protected parties(s: Shipment) {
    return [
      { id: 'snd-h', title: this.i18n.x('Pengirim', 'Sender'), party: s.sender },
      { id: 'rcv-h', title: this.i18n.x('Penerima', 'Receiver'), party: s.receiver },
    ];
  }

  protected vol = (s: Shipment) => volumetricKg(s.parcel.lengthCm, s.parcel.widthCm, s.parcel.heightCm);

  protected readonly markers = computed<MapMarker[]>(() => {
    const s = this.s();
    if (!s) return [];
    const out: MapMarker[] = [
      { id: 'snd', lat: s.sender.lat, lng: s.sender.lng, icon: 'house', tone: 'brand', title: this.i18n.x('Pengirim: ', 'Sender: ') + s.sender.name, label: this.i18n.x('Pengirim', 'Sender') },
      { id: 'rcv', lat: s.receiver.lat, lng: s.receiver.lng, icon: 'map-pin', tone: 'accent', title: this.i18n.x('Penerima: ', 'Receiver: ') + s.receiver.name, label: this.i18n.x('Penerima', 'Receiver') },
    ];
    const hubs = s.sender.hub === s.receiver.hub ? [s.sender.hub] : [s.sender.hub, s.receiver.hub];
    for (const h of hubs) out.push({ id: 'hub-' + h, lat: HUB_BY_ID[h].lat, lng: HUB_BY_ID[h].lng, icon: 'warehouse', tone: 'muted', title: this.i18n.x('Hub ', 'Hub ') + HUB_BY_ID[h].city });
    const now = this.current();
    if (now) out.push(now);
    return out;
  });

  protected readonly lines = computed<MapLine[]>(() => {
    const s = this.s();
    return s ? [{ id: 'route', points: [[s.sender.lat, s.sender.lng], [s.receiver.lat, s.receiver.lng]], tone: 'muted', dashed: true, weight: 2 }] : [];
  });

  private current(): MapMarker | null {
    const s = this.s();
    if (!s) return null;
    if (s.status === 'in-transit') {
      const m = this.store.manifest(s.manifestId);
      return m ? { id: 'now', lat: m.lat, lng: m.lng, icon: m.mode === 'air' ? 'plane' : 'truck', tone: 'info', pulse: true, glide: true, title: `${m.id} · ${this.labels.mode(m.mode)}`, label: m.id } : null;
    }
    const courierId = s.status === 'out-for-delivery' ? s.deliveryCourierId : s.status === 'pickup-assigned' || s.status === 'picked-up' ? s.pickupCourierId : undefined;
    const c = this.store.courier(courierId);
    if (!c) return null;
    const kind = this.store.vehicle(c.vehicleId)?.kind ?? 'motor';
    return { id: 'now', lat: c.lat, lng: c.lng, icon: kind === 'motor' ? 'bike' : kind === 'van' ? 'van' : 'truck', tone: 'ok', pulse: true, glide: true, title: this.i18n.x('Kurir ', 'Courier ') + c.name, label: c.name.split(' ')[0] };
  }

  protected readonly whereNow = computed(() => {
    const m = this.current();
    return m ? m.title : null;
  });

  protected open(d: Dialog): void {
    if (d === 'reschedule') {
      this.rsAt.set(toLocalInput(this.store.clock() + 3 * HOUR));
      this.rsError.set('');
    }
    if (d === 'cancel') this.reason.set('');
    this.dialog.set(d);
  }

  protected copy(id: string): void {
    navigator.clipboard?.writeText(id).then(
      () => this.toast.show(this.i18n.x('Nomor resi disalin', 'Tracking number copied')),
      () => this.toast.show(this.i18n.x('Gagal menyalin', 'Could not copy'), 'bad'),
    );
  }

  protected saveNote(id: string): void {
    this.store.addNote(id, this.noteText().trim());
    this.toast.show(this.i18n.x('Catatan disimpan', 'Note saved'));
  }

  protected doCancel(s: Shipment): void {
    const err = this.store.cancel(s.id, this.reason().trim() || undefined);
    this.dialog.set(null);
    this.toast.show(err ? this.i18n.x('Tidak dapat dibatalkan: kurir sudah menjemput paket.', 'Cannot cancel: the parcel has already been picked up.') : this.i18n.x(`Pesanan ${s.id} dibatalkan`, `Order ${s.id} cancelled`), err ? 'bad' : 'ok');
  }

  protected doReschedule(s: Shipment): void {
    const at = fromLocalInput(this.rsAt());
    if (!Number.isFinite(at) || at < this.store.clock()) {
      this.rsError.set(this.i18n.x('Pilih waktu yang belum lewat.', 'Pick a time that is not in the past.'));
      return;
    }
    const err = this.store.reschedule(s.id, at);
    this.dialog.set(null);
    this.toast.show(err ? this.i18n.x('Gagal menjadwalkan ulang.', 'Could not reschedule.') : this.i18n.x(`Dijadwalkan ulang: ${this.i18n.dateTime(at)}`, `Rescheduled for ${this.i18n.dateTime(at)}`), err ? 'bad' : 'ok');
  }

  protected doReturn(s: Shipment): void {
    const err = this.store.returnToSender(s.id);
    this.dialog.set(null);
    this.toast.show(err ? this.i18n.x('Gagal mengembalikan paket.', 'Could not return the parcel.') : this.i18n.x('Paket ditandai dikembalikan ke pengirim', 'Parcel marked as returned to sender'), err ? 'bad' : 'ok');
  }

  protected print(): void {
    this.printing.set(true);
    setTimeout(() => {
      window.print();
      this.printing.set(false);
    }, 80);
  }

  protected hubPlace(id: HubId): string {
    const h = HUB_BY_ID[id];
    return `${h.city}, ${h.province}`;
  }

  protected courierName(s: Shipment): string {
    return this.store.courier(s.deliveryCourierId ?? '')?.name ?? '';
  }
}

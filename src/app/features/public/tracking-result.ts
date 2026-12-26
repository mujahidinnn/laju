import { Component, computed, inject, input } from '@angular/core';
import { HUB_BY_ID } from '../../core/data/hubs';
import { milestoneIndex, MILESTONES } from '../../core/domain/status';
import { Shipment } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { GeoPhoto } from '../../shared/components/geo-photo';
import { Icon } from '../../shared/components/icon';
import { LajuMap, MapLine, MapMarker } from '../../shared/components/laju-map';
import { QrCode } from '../../shared/components/qr-code';
import { SignatureView } from '../../shared/components/signature-view';
import { StatusChip } from '../../shared/components/status-chip';
import { Timeline } from '../../shared/components/timeline';

@Component({
  selector: 'app-tracking-result',
  imports: [Icon, GeoPhoto, LajuMap, QrCode, SignatureView, StatusChip, Timeline],
  template: `
    <section class="page pb-6" [attr.aria-labelledby]="'res-' + s().id">
      <div class="card card-pad max-w-6xl">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0">
            <h2 [id]="'res-' + s().id" class="mono break-all text-2xl sm:text-3xl">{{ s().id }}</h2>
            <p class="mt-1 flex flex-wrap items-center gap-x-2 text-lg font-bold">{{ labels.hub(s().sender.hub) }} <app-icon name="arrow-right" [size]="18" class="text-accent-ink" /> {{ labels.hub(s().receiver.hub) }}<span class="chip-neutral">{{ labels.service(s().service) }}</span></p>
          </div>
          <div class="flex flex-col items-start gap-2 sm:items-end">
            <span class="text-lg"><app-status-chip [status]="s().status" /></span>
            <p class="text-sm font-semibold" [class.text-bad]="eta().late">{{ eta().text }}</p>
          </div>
        </div>

        <ol class="mt-6 grid grid-cols-7 gap-1.5" [attr.aria-label]="i18n.x('Tahapan pengiriman', 'Delivery progress')">
          @for (m of milestones(); track m.status; let i = $index) {
            <li class="min-w-0" [attr.aria-current]="m.state === 'current' ? 'step' : null">
              <span class="block h-2 rounded-full" [class]="bar(m.state)"></span>
              <span class="mt-1.5 hidden text-xs leading-tight md:block" [class]="m.state === 'todo' ? 'text-muted' : 'font-bold'">{{ m.label }}</span>
              <span class="sr-only">{{ m.label }}: {{ m.state === 'done' ? i18n.x('selesai', 'done') : m.state === 'current' ? i18n.x('saat ini', 'current') : i18n.x('belum', 'upcoming') }}</span>
            </li>
          }
        </ol>
        <p class="mt-3 text-sm md:hidden">{{ i18n.x('Tahap', 'Step') }} {{ step() + 1 }}/{{ milestones().length }}: <strong>{{ labels.status(s().status) }}</strong></p>
        @if (s().status === 'delivery-failed' && s().exception; as ex) {
          <p class="mt-4 rounded-xl bg-bad-soft px-3 py-2 text-sm font-semibold text-bad">{{ labels.failReason(ex.reason) }}. {{ i18n.x('Pengantaran akan dijadwalkan ulang.', 'Delivery will be rescheduled.') }}</p>
        }
        @if (s().status === 'cancelled') { <p class="mt-4 rounded-xl bg-sunken px-3 py-2 text-sm font-semibold">{{ i18n.x('Pesanan ini dibatalkan sebelum dijemput.', 'This order was cancelled before pickup.') }}</p> }
        @if (s().status === 'returned') { <p class="mt-4 rounded-xl bg-bad-soft px-3 py-2 text-sm font-semibold text-bad">{{ i18n.x('Paket dikembalikan ke pengirim setelah percobaan antar gagal.', 'The parcel was returned to the sender after failed delivery attempts.') }}</p> }
      </div>
    </section>

    <div class="page grid max-w-[80rem] gap-6 pb-6 lg:grid-cols-[1.4fr_1fr]">
      <section aria-labelledby="map-title">
        <h3 id="map-title" class="sr-only">{{ i18n.x('Peta', 'Map') }}</h3>
        <app-map class="h-80 sm:h-[26rem]" [markers]="markers()" [lines]="lines()" [fitKey]="s().status + s().id" [label]="i18n.x('Peta rute paket', 'Parcel route map')" />
        <p class="mt-2 flex items-start gap-2 text-sm text-muted" aria-live="polite"><app-icon name="locate-fixed" [size]="16" class="mt-0.5" />{{ position().text }}{{ updated() }}</p>
        <p class="mt-1 text-xs text-muted">{{ i18n.x('Garis putus-putus adalah rute lurus antartitik, bukan jalan sebenarnya.', 'The dashed line is a straight route between points, not the actual road.') }}</p>
      </section>

      <div class="space-y-6">
        <section class="card card-pad" aria-labelledby="hist-title">
          <h3 id="hist-title" class="text-lg">{{ i18n.x('Riwayat perjalanan', 'Journey history') }}</h3>
          <div class="mt-4"><app-timeline [shipment]="s()" audience="public" /></div>
        </section>
      </div>
    </div>

    <div class="page grid max-w-[80rem] gap-6 pb-10 md:grid-cols-2 lg:grid-cols-3">
      <section class="card card-pad" aria-labelledby="sum-title">
        <h3 id="sum-title" class="text-lg">{{ i18n.x('Ringkasan paket', 'Parcel summary') }}</h3>
        <dl class="mt-3 space-y-2.5 text-sm">
          <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Isi', 'Contents') }}</dt><dd class="text-end font-semibold">{{ labels.parcelKind(s().parcel.kind) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Berat tertagih', 'Chargeable weight') }}</dt><dd class="font-semibold">{{ i18n.kg(s().fee.chargeableKg) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Pengirim', 'Sender') }}</dt><dd class="text-end font-semibold">{{ labels.mask(s().sender.name) }}<span class="block text-xs font-normal text-muted">{{ labels.hub(s().sender.hub) }}</span></dd></div>
          <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Penerima', 'Receiver') }}</dt><dd class="text-end font-semibold">{{ labels.mask(s().receiver.name) }}<span class="block text-xs font-normal text-muted">{{ labels.maskPhone(s().receiver.phone) }} · {{ labels.hub(s().receiver.hub) }}</span></dd></div>
          @if (s().codIdr > 0) { <div class="flex justify-between gap-3"><dt class="text-muted">COD</dt><dd class="font-semibold">{{ i18n.idr(s().codIdr) }}</dd></div> }
          @if (s().parcel.insured) { <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Asuransi', 'Insurance') }}</dt><dd class="font-semibold">{{ i18n.x('Ya', 'Yes') }}</dd></div> }
          @if (courier(); as c) { <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Kurir', 'Courier') }}</dt><dd class="font-semibold">{{ c.name.split(' ')[0] }} · <app-icon name="star" [size]="12" class="text-warn" /> {{ i18n.dec(c.rating) }}</dd></div> }
        </dl>
        <p class="mt-3 text-xs text-muted">{{ i18n.x('Nama, telepon, dan alamat disamarkan demi privasi penerima.', 'Names, phone numbers and addresses are masked to protect the receiver’s privacy.') }}</p>
      </section>

      @if (s().pod; as pod) {
        <section class="card card-pad" aria-labelledby="pod-title">
          <h3 id="pod-title" class="flex items-center gap-2 text-lg"><app-icon name="badge-check" [size]="18" class="text-ok" />{{ i18n.x('Bukti serah terima', 'Proof of delivery') }}</h3>
          <dl class="mt-3 space-y-2.5 text-sm">
            <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Diterima oleh', 'Received by') }}</dt><dd class="font-semibold">{{ labels.mask(pod.recipient) }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Hubungan', 'Relation') }}</dt><dd class="font-semibold">{{ labels.relation(pod.relation) }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-muted">{{ i18n.x('Waktu', 'Time') }}</dt><dd class="text-end font-semibold">{{ i18n.dateTime(pod.at) }}</dd></div>
          </dl>
          <p class="label mt-4">{{ i18n.x('Tanda tangan', 'Signature') }}</p>
          <app-signature [path]="pod.signature" [label]="i18n.x('Tanda tangan penerima', 'Recipient signature')" />
          @if (pod.photo) { <app-geo-photo class="mt-4" [src]="pod.photo" [geo]="pod.geo" [decimals]="3" [at]="pod.at" [target]="s().receiver" [place]="hubPlace()" [alt]="i18n.x('Foto paket di lokasi tujuan', 'Photo of the parcel at the destination')" /> }
        </section>
      }

      <section class="card card-pad" aria-labelledby="share-title">
        <h3 id="share-title" class="text-lg">{{ i18n.x('Bagikan', 'Share') }}</h3>
        <div class="mt-3 flex items-center gap-4">
          <app-qr [text]="url()" [size]="104" [label]="i18n.x('Kode QR tautan pelacakan', 'QR code of the tracking link')" />
          <div class="min-w-0 space-y-2">
            <p class="break-all text-xs text-muted">{{ url() }}</p>
            <button type="button" class="btn-ghost btn-sm" (click)="share()"><app-icon name="share-2" [size]="14" />{{ i18n.x('Bagikan tautan', 'Share link') }}</button>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class TrackingResult {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  private readonly toast = inject(ToastService);
  readonly shipment = input.required<Shipment>();
  protected readonly s = this.shipment;

  protected hubPlace(): string {
    const h = HUB_BY_ID[this.s().receiver.hub];
    return `${h.city}, ${h.province}`;
  }

  protected readonly step = computed(() => milestoneIndex(this.s().status));
  protected readonly milestones = computed(() => {
    const st = this.s().status;
    const idx = this.step();
    return MILESTONES.map((m, i) => {
      let status = m;
      if (i === 5 && st === 'delivery-failed') status = 'delivery-failed';
      if (i === 6 && st === 'returned') status = 'returned';
      const state = st === 'cancelled' ? 'todo' : st === 'delivered' || i < idx ? 'done' : i === idx ? 'current' : 'todo';
      const bad = (st === 'delivery-failed' && i === 5) || (st === 'returned' && i === 6);
      return { status: m, label: this.labels.status(status), state: bad ? 'bad' : state } as { status: string; label: string; state: 'done' | 'current' | 'todo' | 'bad' };
    });
  });
  protected bar = (state: string) => (state === 'done' ? 'bg-ok' : state === 'current' ? 'bg-accent' : state === 'bad' ? 'bg-bad' : 'bg-line');

  protected readonly eta = computed(() => {
    const s = this.s();
    const x = this.i18n.x.bind(this.i18n);
    if (s.status === 'delivered' && s.pod) {
      const late = s.pod.at > s.slaAt;
      return { late, text: late ? x(`Terkirim terlambat, ${this.i18n.dateTime(s.pod.at)}`, `Delivered late, ${this.i18n.dateTime(s.pod.at)}`) : x(`Terkirim tepat waktu, ${this.i18n.dateTime(s.pod.at)}`, `Delivered on time, ${this.i18n.dateTime(s.pod.at)}`) };
    }
    if (s.status === 'returned') return { late: false, text: x('Dikembalikan ke pengirim', 'Returned to sender') };
    if (s.status === 'cancelled') return { late: false, text: x('Pesanan dibatalkan', 'Order cancelled') };
    if (this.store.clock() > s.slaAt) return { late: true, text: x(`Terlambat dari janji ${this.i18n.shortDate(s.slaAt)}, sedang kami kejar`, `Past the ${this.i18n.shortDate(s.slaAt)} promise, we are catching up`) };
    return { late: false, text: x(`Estimasi tiba ${this.i18n.shortDate(s.etaAt)}`, `Estimated ${this.i18n.shortDate(s.etaAt)}`) };
  });

  protected readonly courier = computed(() => {
    const s = this.s();
    const pickup = s.status === 'pickup-assigned' || s.status === 'picked-up';
    const delivery = s.status === 'out-for-delivery' || s.status === 'delivery-failed' || s.status === 'delivered';
    return this.store.courier(pickup ? s.pickupCourierId : delivery ? s.deliveryCourierId : undefined);
  });

  /** Where the parcel is right now, when it can be known. */
  protected readonly position = computed(() => {
    const s = this.s();
    const x = this.i18n.x.bind(this.i18n);
    const c = this.courier();
    if (s.status === 'out-for-delivery' && c) return { lat: c.lat, lng: c.lng, icon: 'bike' as const, title: x(`Kurir ${c.name.split(' ')[0]}`, `Courier ${c.name.split(' ')[0]}`), text: x(`Kurir ${c.name.split(' ')[0]} sedang mengantar paket ini. `, `Courier ${c.name.split(' ')[0]} is delivering this parcel. `) };
    if (s.status === 'pickup-assigned' && c) return { lat: c.lat, lng: c.lng, icon: 'bike' as const, title: x(`Kurir ${c.name.split(' ')[0]}`, `Courier ${c.name.split(' ')[0]}`), text: x(`Kurir ${c.name.split(' ')[0]} menuju lokasi penjemputan. `, `Courier ${c.name.split(' ')[0]} is heading to the pickup point. `) };
    const m = s.status === 'in-transit' ? this.store.manifest(s.manifestId) : undefined;
    if (m?.status === 'departed') return { lat: m.lat, lng: m.lng, icon: m.mode === 'air' ? ('plane' as const) : ('truck' as const), title: this.labels.mode(m.mode), text: x(`Paket sedang dalam perjalanan ${m.mode === 'air' ? 'udara' : 'darat'} ${this.labels.hub(m.from)} ke ${this.labels.hub(m.to)}. `, `The parcel is travelling by ${m.mode === 'air' ? 'air' : 'road'} from ${this.labels.hub(m.from)} to ${this.labels.hub(m.to)}. `) };
    return { text: x(`Posisi terakhir: ${this.labels.status(s.status).toLowerCase()}. `, `Last known: ${this.labels.status(s.status).toLowerCase()}. `) };
  });

  protected updated = computed(() => {
    const last = this.s().events.at(-1);
    return last ? this.i18n.x(`Diperbarui ${this.i18n.rel(last.at, this.store.clock())}.`, `Updated ${this.i18n.rel(last.at, this.store.clock())}.`) : '';
  });

  private readonly route = computed(() => {
    const s = this.s();
    const o = HUB_BY_ID[s.sender.hub];
    const d = HUB_BY_ID[s.receiver.hub];
    return { o, d, same: o.id === d.id };
  });

  protected readonly markers = computed<MapMarker[]>(() => {
    const s = this.s();
    const { o, d, same } = this.route();
    const list: MapMarker[] = [
      { id: 'sender', lat: s.sender.lat, lng: s.sender.lng, icon: 'map-pin', tone: 'info', title: this.i18n.x('Pengirim', 'Sender') },
      { id: 'receiver', lat: s.receiver.lat, lng: s.receiver.lng, icon: 'house', tone: 'ok', title: this.i18n.x('Penerima', 'Receiver') },
      { id: 'hub-o', lat: o.lat, lng: o.lng, icon: 'warehouse', tone: 'brand', title: this.i18n.x(`Hub ${o.city}`, `${o.city} hub`), label: o.city },
    ];
    if (!same) list.push({ id: 'hub-d', lat: d.lat, lng: d.lng, icon: 'warehouse', tone: 'brand', title: this.i18n.x(`Hub ${d.city}`, `${d.city} hub`), label: d.city });
    const p = this.position();
    if ('lat' in p && p.lat !== undefined && p.lng !== undefined && p.icon) list.push({ id: 'now', lat: p.lat, lng: p.lng, icon: p.icon, tone: 'accent', title: p.title ?? '', pulse: true, glide: true });
    return list;
  });

  protected readonly lines = computed<MapLine[]>(() => {
    const s = this.s();
    const { o, d, same } = this.route();
    const pts: [number, number][] = [[s.sender.lat, s.sender.lng], [o.lat, o.lng], ...(same ? [] : [[d.lat, d.lng] as [number, number]]), [s.receiver.lat, s.receiver.lng]];
    return [{ id: 'route', points: pts, dashed: true, tone: 'brand', weight: 3 }];
  });

  protected readonly url = computed(() => `${typeof location === 'undefined' ? '' : location.origin}/${this.i18n.lang()}/lacak/${this.s().id}`);

  protected async share(): Promise<void> {
    const url = this.url();
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: `Laju ${this.s().id}`, url });
      else {
        await navigator.clipboard.writeText(url);
        this.toast.show(this.i18n.x('Tautan disalin', 'Link copied'));
      }
    } catch {
      this.toast.show(this.i18n.x('Tautan tidak dapat disalin', 'Could not copy the link'), 'bad');
    }
  }
}

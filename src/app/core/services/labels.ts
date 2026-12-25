import { Injectable, inject } from '@angular/core';
import { HUB_BY_ID } from '../data/hubs';
import { CourierStatus, FailReason, HubId, ParcelKind, ServiceId, Shipment, ShipmentStatus, TrackingEvent, VehicleKind, VehicleStatus } from '../models/types';
import { FAIL_REASONS, STATUS_META } from '../domain/status';
import { I18nService } from './i18n.service';
import { WorldStore } from './world.store';

export const RELATIONS = ['self', 'family', 'security', 'reception', 'neighbour'] as const;
export type Relation = (typeof RELATIONS)[number];

/** Display text for domain codes, in the active language. */
@Injectable({ providedIn: 'root' })
export class Labels {
  private readonly i18n = inject(I18nService);
  private readonly store = inject(WorldStore);

  hub = (id: HubId) => HUB_BY_ID[id].city;
  status = (s: ShipmentStatus) => this.i18n.x(STATUS_META[s].id, STATUS_META[s].en);
  tone = (s: ShipmentStatus) => STATUS_META[s].tone;
  failReason = (r: FailReason) => this.i18n.x(FAIL_REASONS[r].id, FAIL_REASONS[r].en);

  service(s: ServiceId): string {
    return { 'same-day': this.i18n.x('Sameday', 'Same-day'), express: 'Express', regular: this.i18n.x('Reguler', 'Regular'), cargo: 'Cargo' }[s];
  }

  serviceTagline(s: ServiceId): string {
    const x = this.i18n.x.bind(this.i18n);
    return {
      'same-day': x('Tiba hari ini, satu kota', 'Arrives today, within one city'),
      express: x('Cepat antarkota, lewat udara bila jauh', 'Fast intercity, by air when far'),
      regular: x('Hemat, pengiriman darat', 'Economical, by road'),
      cargo: x('Barang besar, min. 10 kg', 'Heavy goods, 10 kg minimum'),
    }[s];
  }

  parcelKind(k: ParcelKind): string {
    const x = this.i18n.x.bind(this.i18n);
    return { document: x('Dokumen', 'Documents'), fashion: x('Pakaian & fesyen', 'Fashion'), electronics: x('Elektronik', 'Electronics'), food: x('Makanan & minuman', 'Food & drink'), fragile: x('Mudah pecah', 'Fragile'), general: x('Barang umum', 'General goods') }[k];
  }

  vehicleKind(k: VehicleKind): string {
    return { motor: this.i18n.x('Motor', 'Motorbike'), van: 'Van', truck: this.i18n.x('Truk', 'Truck') }[k];
  }

  vehicleStatus(s: VehicleStatus): string {
    return { available: this.i18n.x('Tersedia', 'Available'), 'in-use': this.i18n.x('Dipakai', 'In use'), maintenance: this.i18n.x('Perawatan', 'In maintenance') }[s];
  }

  courierStatus(s: CourierStatus): string {
    const x = this.i18n.x.bind(this.i18n);
    return { offline: x('Tidak bertugas', 'Off duty'), idle: x('Siap tugas', 'Available'), enroute: x('Menuju lokasi', 'On the way'), service: x('Di lokasi', 'At stop'), break: x('Istirahat', 'On break') }[s];
  }

  relation(r: string): string {
    const x = this.i18n.x.bind(this.i18n);
    const map: Record<string, string> = { self: x('Penerima langsung', 'Recipient'), family: x('Keluarga', 'Family'), security: x('Satpam', 'Security guard'), reception: x('Resepsionis', 'Receptionist'), neighbour: x('Tetangga', 'Neighbour') };
    return map[r] ?? r;
  }

  mode(m: 'road' | 'air'): string {
    return m === 'air' ? this.i18n.x('Udara', 'Air') : this.i18n.x('Darat', 'Road');
  }

  firstName(courierId: string | undefined): string {
    return this.store.courier(courierId)?.name.split(' ')[0] ?? '';
  }

  /** Masks a person's name for the public tracking page: "Budi Santoso" → "B*** S******". */
  mask(name: string): string {
    return name.split(' ').map((p) => p[0] + '*'.repeat(Math.max(2, p.length - 1))).join(' ');
  }

  maskPhone(p: string): string {
    return p.length > 6 ? `${p.slice(0, 4)}****${p.slice(-3)}` : p;
  }

  /** One sentence for a tracking event. Public text hides full courier names and contact details. */
  event(e: TrackingEvent, s: Shipment, audience: 'public' | 'ops' = 'public'): string {
    const x = this.i18n.x.bind(this.i18n);
    const who = audience === 'ops' ? (this.store.courier(e.courierId)?.name ?? '') : this.firstName(e.courierId);
    const hub = e.hub ? this.hub(e.hub) : '';
    switch (e.status) {
      case 'created':
        return x(`Pesanan dibuat di ${hub}`, `Order created in ${hub}`);
      case 'pickup-assigned':
        return x(`Kurir ${who} ditugaskan menjemput paket`, `Courier ${who} assigned to pick up the parcel`);
      case 'picked-up':
        return x(`Paket dijemput oleh kurir ${who}`, `Parcel picked up by courier ${who}`);
      case 'at-origin-hub':
        return e.code === 'manifest-loaded' ? x(`Dimuat ke manifest ${e.ref}`, `Loaded onto manifest ${e.ref}`) : x(`Tiba dan diproses di hub ${hub}`, `Arrived and processed at ${hub} hub`);
      case 'in-transit': {
        const to = this.hub(s.receiver.hub);
        return e.code === 'by-air' ? x(`Berangkat dari ${hub} ke ${to} lewat udara`, `Departed ${hub} for ${to} by air`) : x(`Berangkat dari ${hub} ke ${to} lewat darat`, `Departed ${hub} for ${to} by road`);
      }
      case 'at-destination-hub':
        if (e.code === 'sorted') return x(`Disortir di hub ${hub}, siap diantar`, `Sorted at ${hub} hub, ready for delivery`);
        if (e.code === 'rescheduled') return x(`Pengantaran dijadwalkan ulang, paket kembali ke hub ${hub}`, `Delivery rescheduled, parcel back at ${hub} hub`);
        return x(`Tiba di hub ${hub}`, `Arrived at ${hub} hub`);
      case 'out-for-delivery':
        return x(`Kurir ${who} sedang mengantar paket ke alamat tujuan`, `Courier ${who} is out delivering the parcel`);
      case 'delivered':
        return s.pod ? x(`Paket diterima oleh ${audience === 'public' ? this.mask(s.pod.recipient) : s.pod.recipient} (${this.relation(s.pod.relation).toLowerCase()})`, `Parcel received by ${audience === 'public' ? this.mask(s.pod.recipient) : s.pod.recipient} (${this.relation(s.pod.relation).toLowerCase()})`) : x('Paket diterima', 'Parcel received');
      case 'delivery-failed': {
        const why = e.ref ? this.failReason(e.ref as FailReason) : '';
        return x(`Pengantaran gagal: ${why}`, `Delivery attempt failed: ${why}`);
      }
      case 'returned':
        return e.code === 'auto-return' ? x(`Batas percobaan tercapai, paket dikembalikan ke pengirim di ${hub}`, `Attempt limit reached, parcel returned to sender in ${hub}`) : x(`Paket dikembalikan ke pengirim di ${hub}`, `Parcel returned to sender in ${hub}`);
      case 'cancelled':
        return x('Pesanan dibatalkan', 'Order cancelled');
    }
  }
}

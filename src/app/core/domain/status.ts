import { ShipmentStatus } from '../models/types';

export type Tone = 'neutral' | 'info' | 'warn' | 'ok' | 'bad';

export const STATUS_META: Record<ShipmentStatus, { id: string; en: string; tone: Tone }> = {
  created: { id: 'Pesanan dibuat', en: 'Order created', tone: 'neutral' },
  'pickup-assigned': { id: 'Kurir jemput ditugaskan', en: 'Pickup courier assigned', tone: 'info' },
  'picked-up': { id: 'Paket dijemput', en: 'Picked up', tone: 'info' },
  'at-origin-hub': { id: 'Di hub asal', en: 'At origin hub', tone: 'info' },
  'in-transit': { id: 'Dalam perjalanan antarkota', en: 'In transit', tone: 'info' },
  'at-destination-hub': { id: 'Di hub tujuan', en: 'At destination hub', tone: 'info' },
  'out-for-delivery': { id: 'Sedang diantar', en: 'Out for delivery', tone: 'warn' },
  delivered: { id: 'Terkirim', en: 'Delivered', tone: 'ok' },
  'delivery-failed': { id: 'Gagal antar', en: 'Delivery failed', tone: 'bad' },
  returned: { id: 'Dikembalikan ke pengirim', en: 'Returned to sender', tone: 'bad' },
  cancelled: { id: 'Dibatalkan', en: 'Cancelled', tone: 'neutral' },
};

export const ALL_STATUSES = Object.keys(STATUS_META) as ShipmentStatus[];

/** Milestones shown as the progress bar on the public tracking page. */
export const MILESTONES: ShipmentStatus[] = ['created', 'picked-up', 'at-origin-hub', 'in-transit', 'at-destination-hub', 'out-for-delivery', 'delivered'];

const RANK: Record<ShipmentStatus, number> = {
  created: 0,
  'pickup-assigned': 0,
  'picked-up': 1,
  'at-origin-hub': 2,
  'in-transit': 3,
  'at-destination-hub': 4,
  'out-for-delivery': 5,
  'delivery-failed': 5,
  delivered: 6,
  returned: 6,
  cancelled: 0,
};

export const milestoneIndex = (s: ShipmentStatus) => RANK[s];
export const isFinal = (s: ShipmentStatus) => s === 'delivered' || s === 'returned' || s === 'cancelled';
export const isOpen = (s: ShipmentStatus) => !isFinal(s);
/** Ops may cancel only before the courier has the parcel. */
export const canCancel = (s: ShipmentStatus) => s === 'created' || s === 'pickup-assigned';

export const FAIL_REASONS = {
  absent: { id: 'Penerima tidak di tempat', en: 'Recipient not home' },
  'wrong-address': { id: 'Alamat tidak ditemukan', en: 'Address not found' },
  refused: { id: 'Paket ditolak penerima', en: 'Recipient refused the parcel' },
  closed: { id: 'Lokasi tutup', en: 'Location closed' },
  'no-cod-cash': { id: 'Penerima belum siap membayar COD', en: 'Recipient could not pay COD' },
  unreachable: { id: 'Penerima tidak dapat dihubungi', en: 'Recipient unreachable' },
} as const;

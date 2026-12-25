import { dayStart } from '../../core/domain/ops';
import { Shipment, VehicleKind, World } from '../../core/models/types';

/** Same speeds the simulator uses, so the ETA matches what the drive really takes. */
const SPEED_KMH: Record<VehicleKind, number> = { motor: 22, van: 19, truck: 16 };

export const etaMinutes = (km: number, kind: VehicleKind = 'motor'): number => Math.max(1, Math.round((km / SPEED_KMH[kind]) * 60));

export const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** wa.me wants the number in international form without a plus sign: 0812... becomes 62812... */
export function waHref(phone: string): string {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.startsWith('0') ? '62' + d.slice(1) : d}`;
}

/** Normalises what a courier types or scans so "lj 2412..." and "LJ2412..." compare equal. */
export const normalizeResi = (text: string): string => text.replace(/[\s-]/g, '').toUpperCase();

export type DoneKind = 'pickup' | 'delivered' | 'failed';
export interface DoneItem {
  shipment: Shipment;
  kind: DoneKind;
  at: number;
}

/** Everything this courier completed on the current simulated day, newest first, read from shipment events. */
export function todayDone(w: World, courierId: string): DoneItem[] {
  const from = dayStart(w.clock);
  const out: DoneItem[] = [];
  for (const s of w.shipments) {
    if (s.pickupCourierId !== courierId && s.deliveryCourierId !== courierId) continue;
    for (const e of s.events) {
      if (e.courierId !== courierId || e.at < from) continue;
      if (e.status === 'picked-up') out.push({ shipment: s, kind: 'pickup', at: e.at });
      else if (e.status === 'delivered') out.push({ shipment: s, kind: 'delivered', at: e.at });
      else if (e.status === 'delivery-failed') out.push({ shipment: s, kind: 'failed', at: e.at });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

import { HUB_BY_ID } from '../data/hubs';
import { Courier, EventCode, FailReason, HubId, NewShipmentInput, ProofOfDelivery, ServiceId, Settlement, Shipment, ShipmentStatus, TrackingEvent, World } from '../models/types';
import { loadOf } from './dispatch';
import { geocode } from './geo';
import { Rng } from './rng';
import { makeResi } from './resi';
import { quote, slaHours, zoneBetween } from './tariff';

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const WIB = 7 * HOUR;

/** 00:00 WIB of the day containing `ms`. */
export const dayStart = (ms: number) => Math.floor((ms + WIB) / DAY) * DAY - WIB;

const PROCESSING_MIN: Record<ServiceId, [number, number]> = { 'same-day': [10, 25], express: [40, 90], regular: [120, 240], cargo: [180, 300] };

export const processingMinutes = (rng: Rng, service: ServiceId) => rng.int(...PROCESSING_MIN[service]);

export function addEvent(w: World, s: Shipment, status: ShipmentStatus, extra: { hub?: HubId; courierId?: string; code?: EventCode; ref?: string; note?: string } = {}): TrackingEvent {
  const ev: TrackingEvent = { at: w.clock, status, ...extra };
  s.status = status;
  s.events.push(ev);
  return ev;
}

export const findShipment = (w: World, id: string) => w.shipments.find((s) => s.id === id);
export const findCourier = (w: World, id?: string) => (id ? w.couriers.find((c) => c.id === id) : undefined);

export function createShipment(w: World, input: NewShipmentInput, rng: Rng, readyInMin = 0): Shipment | null {
  const fee = quote(w.tariffs, {
    from: input.sender.hub,
    to: input.receiver.hub,
    service: input.service,
    weightKg: input.parcel.weightKg,
    lengthCm: input.parcel.lengthCm,
    widthCm: input.parcel.widthCm,
    heightCm: input.parcel.heightCm,
    valueIdr: input.parcel.valueIdr,
    insured: input.parcel.insured,
    codIdr: input.codIdr,
    promo: input.promo,
  });
  if (!fee) return null;
  let id = makeResi(w.clock, w.seq++);
  while (w.shipments.some((s) => s.id === id)) id = makeResi(w.clock, w.seq++);
  const party = (p: NewShipmentInput['sender']) => ({ ...p, ...geocode(HUB_BY_ID[p.hub], p.address) });
  const zone = zoneBetween(input.sender.hub, input.receiver.hub);
  const sla = slaHours(input.service, zone) * HOUR;
  const s: Shipment = {
    id,
    createdAt: w.clock,
    service: input.service,
    sender: party(input.sender),
    receiver: party(input.receiver),
    parcel: input.parcel,
    fee,
    codIdr: input.codIdr,
    codSettled: false,
    status: 'created',
    events: [],
    attempts: 0,
    slaAt: w.clock + sla,
    etaAt: w.clock + Math.round(sla * 0.8),
    readyAt: w.clock + readyInMin * MIN,
    note: input.note,
  };
  addEvent(w, s, 'created', { hub: input.sender.hub });
  w.shipments.unshift(s);
  return s;
}

export type OpError = 'not-found' | 'bad-status' | 'no-courier' | 'wrong-hub' | 'busy';

export function assignPickup(w: World, shipmentId: string, courierId: string): OpError | null {
  const s = findShipment(w, shipmentId);
  const c = findCourier(w, courierId);
  if (!s || !c) return 'not-found';
  if (s.status !== 'created') return 'bad-status';
  if (c.hub !== s.sender.hub) return 'wrong-hub';
  s.pickupCourierId = c.id;
  addEvent(w, s, 'pickup-assigned', { hub: c.hub, courierId: c.id });
  return null;
}

export function assignDelivery(w: World, shipmentId: string, courierId: string): OpError | null {
  const s = findShipment(w, shipmentId);
  const c = findCourier(w, courierId);
  if (!s || !c) return 'not-found';
  if (s.status !== 'at-destination-hub') return 'bad-status';
  if (c.hub !== s.receiver.hub) return 'wrong-hub';
  s.deliveryCourierId = c.id;
  s.notBefore = undefined;
  addEvent(w, s, 'out-for-delivery', { hub: c.hub, courierId: c.id });
  return null;
}

/** Puts a shipment back in the dispatch queue, unless the courier is already at the door. */
export function unassign(w: World, shipmentId: string): OpError | null {
  const s = findShipment(w, shipmentId);
  if (!s) return 'not-found';
  const c = findCourier(w, s.status === 'pickup-assigned' ? s.pickupCourierId : s.deliveryCourierId);
  if (c?.targetId === s.id && c.status === 'service') return 'busy';
  if (s.status === 'pickup-assigned') {
    s.pickupCourierId = undefined;
    s.events.pop();
    s.status = 'created';
  } else if (s.status === 'out-for-delivery') {
    s.deliveryCourierId = undefined;
    s.events.pop();
    s.status = 'at-destination-hub';
  } else return 'bad-status';
  if (c?.targetId === s.id) c.targetId = undefined;
  return null;
}

export function cancelShipment(w: World, shipmentId: string, note?: string): OpError | null {
  const s = findShipment(w, shipmentId);
  if (!s) return 'not-found';
  if (s.status !== 'created' && s.status !== 'pickup-assigned') return 'bad-status';
  const c = findCourier(w, s.pickupCourierId);
  if (c?.targetId === s.id) c.targetId = undefined;
  addEvent(w, s, 'cancelled', { code: 'cancelled-by-ops', note });
  return null;
}

export function completePickup(w: World, s: Shipment, note?: string, photo?: string): void {
  const c = findCourier(w, s.pickupCourierId);
  if (c?.targetId === s.id) c.targetId = undefined;
  if (photo) s.pickupPhoto = photo;
  addEvent(w, s, 'picked-up', { hub: s.sender.hub, courierId: s.pickupCourierId, note });
}

/** The courier brings every parcel they hold to the origin hub. */
export function dropAtHub(w: World, rng: Rng, c: Courier): number {
  const { carried } = loadOf(w, c.id);
  for (const s of carried) {
    addEvent(w, s, 'at-origin-hub', { hub: s.sender.hub, courierId: c.id });
    s.readyAt = w.clock + processingMinutes(rng, s.service) * MIN;
  }
  if (c.targetId === 'HUB') c.targetId = undefined;
  return carried.length;
}

export function completeDelivery(w: World, s: Shipment, pod: Omit<ProofOfDelivery, 'at'>): void {
  const c = findCourier(w, s.deliveryCourierId);
  s.pod = { ...pod, at: w.clock };
  addEvent(w, s, 'delivered', { hub: s.receiver.hub, courierId: s.deliveryCourierId });
  s.exception = s.exception ? { ...s.exception, resolved: true } : undefined;
  if (c) {
    c.deliveredTotal++;
    if (s.codIdr > 0) {
      c.codOnHand += s.codIdr;
      s.pod.codCollected = s.codIdr;
    }
    if (c.targetId === s.id) c.targetId = undefined;
  }
}

export function failDelivery(w: World, s: Shipment, reason: FailReason, note?: string): void {
  const c = findCourier(w, s.deliveryCourierId);
  s.attempts++;
  s.exception = { reason, at: w.clock, note, resolved: false };
  addEvent(w, s, 'delivery-failed', { hub: s.receiver.hub, courierId: s.deliveryCourierId, code: 'attempt-failed', ref: reason, note });
  if (c?.targetId === s.id) c.targetId = undefined;
}

/** Back to the destination hub, to be dispatched again no earlier than `notBefore`. */
export function reschedule(w: World, s: Shipment, notBefore: number, readyAt = w.clock): OpError | null {
  if (s.status !== 'delivery-failed') return 'bad-status';
  s.deliveryCourierId = undefined;
  s.notBefore = notBefore;
  s.readyAt = Math.max(readyAt, notBefore);
  if (s.exception) s.exception.resolved = true;
  addEvent(w, s, 'at-destination-hub', { hub: s.receiver.hub, code: 'rescheduled' });
  return null;
}

export function returnToSender(w: World, s: Shipment, auto = false): OpError | null {
  if (s.status !== 'delivery-failed' && s.status !== 'at-destination-hub') return 'bad-status';
  if (s.exception) s.exception.resolved = true;
  addEvent(w, s, 'returned', { hub: s.sender.hub, code: auto ? 'auto-return' : undefined });
  return null;
}

export function settleCourier(w: World, courierId: string): Settlement | null {
  const c = findCourier(w, courierId);
  if (!c) return null;
  const items = w.shipments.filter((s) => s.deliveryCourierId === courierId && s.status === 'delivered' && s.codIdr > 0 && !s.codSettled);
  const amount = items.reduce((sum, s) => sum + s.codIdr, 0);
  if (!amount) return null;
  for (const s of items) s.codSettled = true;
  c.codOnHand = Math.max(0, c.codOnHand - amount);
  const settlement: Settlement = { id: `ST-${String(w.seq++).padStart(4, '0')}`, courierId, at: w.clock, amount, shipmentIds: items.map((s) => s.id) };
  w.settlements.unshift(settlement);
  return settlement;
}

export const isLate = (w: World, s: Shipment) => (s.status === 'delivered' ? (s.pod?.at ?? w.clock) > s.slaAt : s.status !== 'cancelled' && s.status !== 'returned' && w.clock > s.slaAt);

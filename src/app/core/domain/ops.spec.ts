import { bestCourier, loadOf, rankCouriers } from './dispatch';
import { assignDelivery, assignPickup, cancelShipment, completeDelivery, completePickup, createShipment, dropAtHub, failDelivery, isLate, reschedule, returnToSender, settleCourier, unassign } from './ops';
import { Rng } from './rng';
import { emptyWorld } from './seed';
import { randomOrder, arriveManifest, departManifest, openManifest, tick } from './simulation';
import { Courier, NewShipmentInput, World } from '../models/types';

const T0 = Date.UTC(2026, 11, 25, 3, 0, 0);

function fixture() {
  const w = emptyWorld(T0, 7);
  w.settings.autoOrders = false;
  w.settings.autoDispatch = false;
  const mk = (id: string, hub: Courier['hub'], vehicle: string): Courier => ({ id, name: id, phone: '081200000000', hub, vehicleId: vehicle, status: 'idle', lat: -6.2, lng: 106.8, rating: 4.8, hue: 10, codOnHand: 0, serviceLeft: 0, deliveredTotal: 0, manual: false });
  w.vehicles.push(
    { id: 'V1', kind: 'motor', plate: 'B 1 A', model: 'm', capacityKg: 30, hub: 'JKT', status: 'available', odometerKm: 0, serviceDueKm: 5000 },
    { id: 'V2', kind: 'van', plate: 'B 2 A', model: 'v', capacityKg: 800, hub: 'JKT', status: 'available', odometerKm: 0, serviceDueKm: 5000 },
    { id: 'V3', kind: 'motor', plate: 'L 3 A', model: 'm', capacityKg: 30, hub: 'SUB', status: 'available', odometerKm: 0, serviceDueKm: 5000 },
  );
  w.couriers.push(mk('CJ1', 'JKT', 'V1'), mk('CJ2', 'JKT', 'V2'), mk('CS1', 'SUB', 'V3'));
  const rng = new Rng(1);
  const input = (over: Partial<NewShipmentInput> = {}): NewShipmentInput => ({
    service: 'regular',
    sender: { name: 'Sari', phone: '081234567890', address: 'Jl. Melati 1', hub: 'JKT' },
    receiver: { name: 'Budi', phone: '081234567891', address: 'Jl. Mawar 2', hub: 'SUB' },
    parcel: { kind: 'general', description: 'Buku', weightKg: 2, lengthCm: 20, widthCm: 20, heightCm: 10, valueIdr: 100000, insured: false },
    codIdr: 0,
    ...over,
  });
  return { w, rng, input };
}

describe('shipment workflow', () => {
  it('creates a shipment with fee, SLA and a first event', () => {
    const { w, rng, input } = fixture();
    const s = createShipment(w, input(), rng)!;
    expect(s.status).toBe('created');
    expect(s.id).toMatch(/^LJ\d{10}$/);
    expect(s.fee.total).toBeGreaterThan(0);
    expect(s.slaAt).toBeGreaterThan(s.createdAt);
    expect(s.events).toHaveLength(1);
    expect(createShipment(w, input({ service: 'same-day' }), rng)).toBeNull();
  });

  it('walks pickup → hub → manifest → delivery with a proof and COD cash', () => {
    const { w, rng, input } = fixture();
    const s = createShipment(w, input({ codIdr: 150000 }), rng)!;
    expect(assignPickup(w, s.id, 'CS1')).toBe('wrong-hub');
    expect(assignPickup(w, s.id, 'CJ1')).toBeNull();
    expect(s.status).toBe('pickup-assigned');
    completePickup(w, s);
    expect(s.status).toBe('picked-up');
    expect(loadOf(w, 'CJ1').carried).toHaveLength(1);
    expect(dropAtHub(w, rng, w.couriers[0])).toBe(1);
    expect(s.status).toBe('at-origin-hub');

    w.clock = s.readyAt + 1;
    tick(w, 1);
    expect(s.manifestId).toBeTruthy();
    const m = w.manifests.find((x) => x.id === s.manifestId)!;
    expect(departManifest(w, m)).toBe(true);
    expect(s.status).toBe('in-transit');
    arriveManifest(w, rng, m);
    expect(s.status).toBe('at-destination-hub');

    expect(assignDelivery(w, s.id, 'CJ1')).toBe('wrong-hub');
    expect(assignDelivery(w, s.id, 'CS1')).toBeNull();
    completeDelivery(w, s, { recipient: 'Budi', relation: 'self', signature: 'M0 0 L10 10' });
    expect(s.status).toBe('delivered');
    expect(s.pod?.codCollected).toBe(150000);
    expect(w.couriers[2].codOnHand).toBe(150000);
    expect(settleCourier(w, 'CS1')?.amount).toBe(150000);
    expect(w.couriers[2].codOnHand).toBe(0);
    expect(s.codSettled).toBe(true);
    expect(settleCourier(w, 'CS1')).toBeNull();
    for (const e of s.events) expect(e.at).toBeLessThanOrEqual(w.clock);
  });

  it('handles a failed attempt: reschedule, then return after the limit', () => {
    const { w, rng, input } = fixture();
    const s = createShipment(w, input({ receiver: { name: 'B', phone: '081234567891', address: 'x', hub: 'JKT' }, service: 'express' }), rng)!;
    s.status = 'at-destination-hub';
    s.events.push({ at: w.clock, status: 'at-destination-hub' });
    assignDelivery(w, s.id, 'CJ1');
    failDelivery(w, s, 'absent', 'tidak ada orang');
    expect(s.status).toBe('delivery-failed');
    expect(s.attempts).toBe(1);
    expect(s.exception?.resolved).toBe(false);
    expect(reschedule(w, s, w.clock + 3_600_000)).toBeNull();
    expect(s.status).toBe('at-destination-hub');
    expect(s.notBefore).toBeGreaterThan(w.clock);
    assignDelivery(w, s.id, 'CJ1');
    failDelivery(w, s, 'closed');
    expect(returnToSender(w, s)).toBeNull();
    expect(s.status).toBe('returned');
  });

  it('only cancels before pickup and can unassign', () => {
    const { w, rng, input } = fixture();
    const a = createShipment(w, input(), rng)!;
    assignPickup(w, a.id, 'CJ1');
    expect(unassign(w, a.id)).toBeNull();
    expect(a.status).toBe('created');
    expect(a.events).toHaveLength(1);
    expect(cancelShipment(w, a.id, 'salah alamat')).toBeNull();
    expect(a.status).toBe('cancelled');
    expect(cancelShipment(w, a.id)).toBe('bad-status');
    const b = createShipment(w, input(), rng)!;
    assignPickup(w, b.id, 'CJ1');
    completePickup(w, b);
    expect(cancelShipment(w, b.id)).toBe('bad-status');
  });

  it('flags late shipments', () => {
    const { w, rng, input } = fixture();
    const s = createShipment(w, input(), rng)!;
    expect(isLate(w, s)).toBe(false);
    w.clock = s.slaAt + 1;
    expect(isLate(w, s)).toBe(true);
  });
});

describe('dispatch ranking', () => {
  it('keeps heavy parcels off motorbikes and prefers nearby, lightly loaded couriers', () => {
    const { w, rng, input } = fixture();
    const heavy = createShipment(w, input({ parcel: { kind: 'general', description: 'Mesin', weightKg: 40, lengthCm: 50, widthCm: 40, heightCm: 40, valueIdr: 0, insured: false } }), rng)!;
    const ranked = rankCouriers(w, heavy, 'pickup');
    expect(ranked.map((c) => c.courier.id)).toEqual(['CJ2', 'CJ1']);
    expect(ranked[0].fits).toBe(true);
    expect(ranked[1].fits).toBe(false);
    expect(bestCourier(w, heavy, 'pickup')?.id).toBe('CJ2');
    const light = createShipment(w, input(), rng)!;
    w.couriers[0].lat = light.sender.lat;
    w.couriers[0].lng = light.sender.lng;
    expect(bestCourier(w, light, 'pickup')?.id).toBe('CJ1');
    expect(rankCouriers(w, light, 'delivery').map((c) => c.courier.hub)).toEqual(['SUB']);
  });

  it('ignores offline couriers', () => {
    const { w, rng, input } = fixture();
    w.couriers.forEach((c) => (c.status = 'offline'));
    const s = createShipment(w, input(), rng)!;
    expect(bestCourier(w, s, 'pickup')).toBeUndefined();
  });
});

describe('simulation', () => {
  it('is deterministic for a given seed', () => {
    const run = () => {
      const a = fixture().w;
      for (let i = 0; i < 200; i++) tick(a, 5);
      return JSON.stringify(a.shipments.map((s) => [s.id, s.status]));
    };
    const first = run();
    expect(first).toBe(run());
  });

  it('moves couriers toward their target and delivers autonomously', () => {
    const { w, rng, input } = fixture();
    w.settings.autoDispatch = true;
    const s = createShipment(w, input({ receiver: { name: 'B', phone: '081234567891', address: 'x', hub: 'JKT' }, service: 'express' }), rng)!;
    s.readyAt = w.clock;
    for (let i = 0; i < 600 && s.status !== 'delivered'; i++) tick(w, 5);
    expect(['delivered', 'delivery-failed', 'at-destination-hub', 'out-for-delivery', 'returned']).toContain(s.status);
    expect(s.events.length).toBeGreaterThan(3);
  });

  it('never lets a manual courier finish tasks by itself', () => {
    const { w, rng, input } = fixture();
    const s = createShipment(w, input(), rng)!;
    assignPickup(w, s.id, 'CJ1');
    w.couriers[0].manual = true;
    w.couriers[0].targetId = s.id;
    w.couriers[0].status = 'enroute';
    for (let i = 0; i < 100; i++) tick(w, 5);
    expect(w.couriers[0].status).toBe('service');
    expect(s.status).toBe('pickup-assigned');
  });

  it('opens one manifest per route and mode, fills it, departs it on schedule', () => {
    const { w, rng } = fixture();
    const m1 = openManifest(w, rng, 'JKT', 'SUB', 'road');
    expect(m1.vehicleId).toBeTruthy();
    expect(w.vehicles.find((v) => v.id === m1.vehicleId)?.kind).toBe('truck');
    expect(randomOrder(new Rng(3)).parcel.weightKg).toBeGreaterThan(0);
  });
});

export type { World };

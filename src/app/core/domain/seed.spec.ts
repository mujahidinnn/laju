import { createWorld } from './seed';
import { tick } from './simulation';
import { isFinal } from './status';
import { World } from '../models/types';

const NOW = Date.UTC(2026, 11, 25, 4, 30, 0);

describe('seed', () => {
  let w: World;
  beforeAll(() => {
    w = createWorld(NOW);
  });

  it('is deterministic', () => {
    const again = createWorld(NOW);
    expect(again.shipments.map((s) => s.id + s.status)).toEqual(w.shipments.map((s) => s.id + s.status));
  });

  it('builds a mixed, consistent history', () => {
    const by = (st: string) => w.shipments.filter((s) => s.status === st).length;
    console.log(w.shipments.length, Object.fromEntries(['created', 'pickup-assigned', 'picked-up', 'at-origin-hub', 'in-transit', 'at-destination-hub', 'out-for-delivery', 'delivered', 'delivery-failed', 'returned'].map((k) => [k, by(k)])), 'manifests', w.manifests.length, 'vehicles', w.vehicles.length);
    expect(w.shipments.length).toBeGreaterThan(50);
    expect(by('delivered')).toBeGreaterThan(20);
    expect(by('out-for-delivery')).toBeGreaterThanOrEqual(1);
    expect(by('in-transit')).toBeGreaterThanOrEqual(1);
    expect(new Set(w.shipments.map((s) => s.id)).size).toBe(w.shipments.length);
  });

  it('keeps events ordered and ending in the current status', () => {
    for (const s of w.shipments) {
      const times = s.events.map((e) => e.at);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(s.events.at(-1)!.status).toBe(s.status);
    }
  });

  it('only delivered shipments carry proof, and COD cash matches', () => {
    for (const s of w.shipments) expect(!!s.pod).toBe(s.status === 'delivered');
    for (const c of w.couriers) {
      const unsettled = w.shipments.filter((s) => s.deliveryCourierId === c.id && s.status === 'delivered' && s.codIdr > 0 && !s.codSettled).reduce((a, s) => a + s.codIdr, 0);
      expect(c.codOnHand).toBe(unsettled);
    }
  });

  it('keeps running without errors and settles into final states', () => {
    const open = () => w.shipments.filter((s) => !isFinal(s.status)).length;
    const before = open();
    const copy = structuredClone(w);
    copy.settings.autoOrders = false;
    for (let i = 0; i < 288 * 6; i++) tick(copy, 5);
    expect(copy.shipments.filter((s) => !isFinal(s.status)).length).toBeLessThan(before);
  });
});

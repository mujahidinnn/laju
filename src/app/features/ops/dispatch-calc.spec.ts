import { describe, expect, it } from 'vitest';
import { createWorld } from '../../core/domain/seed';
import { autoAssignAll, isLocked, verdicts } from './dispatch-calc';

describe('dispatch-calc', () => {
  it('wrong hub courier is rejected', () => {
    const w = createWorld();
    const s = w.shipments.find((x) => x.status !== 'cancelled')!;
    const other = w.couriers.find((c) => c.hub !== s.sender.hub)!;
    const v = verdicts(w, s, 'pickup').get(other.id)!;
    expect(v).toEqual({ ok: false, why: 'hub' });
  });

  it('locks delivery before notBefore', () => {
    const w = createWorld();
    const s = { ...w.shipments[0], notBefore: w.clock + 1000 };
    expect(isLocked(w, s)).toBe(true);
  });

  it('auto assign only moves queue items to pickup/delivery', () => {
    const w = createWorld();
    w.clock += 24 * 3_600_000;
    const queued = w.shipments.filter((s) => s.status === 'created' || s.status === 'at-destination-hub').length;
    const r = autoAssignAll(w);
    expect(r.assigned + r.skipped).toBeLessThanOrEqual(queued);
    expect(w.shipments.filter((s) => s.status === 'created' || s.status === 'at-destination-hub').length).toBe(queued - r.assigned);
  });
});

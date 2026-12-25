import { describe, expect, it } from 'vitest';
import { DAY, dayStart } from '../../core/domain/ops';
import { createWorld } from '../../core/domain/seed';
import { buildReport, inRange, rangeStart } from './reports-calc';

describe('reports-calc', () => {
  const w = createWorld();

  it('range starts are ordered', () => {
    expect(rangeStart('all', w.clock)).toBe(0);
    expect(rangeStart('today', w.clock)).toBe(dayStart(w.clock));
    expect(rangeStart('3d', w.clock)).toBe(dayStart(w.clock) - 2 * DAY);
    expect(inRange(w.shipments, 'today', w.clock).length).toBeLessThanOrEqual(inRange(w.shipments, '3d', w.clock).length);
    expect(inRange(w.shipments, '3d', w.clock).length).toBeLessThanOrEqual(w.shipments.length);
  });

  it('aggregates are consistent', () => {
    const r = buildReport(w.shipments, w.clock);
    expect(r.count).toBe(w.shipments.length);
    expect(r.delivered).toBe(w.shipments.filter((s) => s.status === 'delivered').length);
    expect(r.byService.reduce((n, s) => n + s.count, 0)).toBe(r.count);
    expect(r.perDay.reduce((n, d) => n + d.count, 0)).toBe(r.count);
    expect(r.hubs.reduce((n, h) => n + h.created, 0)).toBe(r.count);
    expect(r.revenue).toBe(r.byService.reduce((n, s) => n + s.revenue, 0));
    expect(r.onTimePct).toBeGreaterThanOrEqual(0);
    expect(r.onTimePct).toBeLessThanOrEqual(100);
    expect(r.routes.length).toBeLessThanOrEqual(8);
  });

  it('empty input gives zeros', () => {
    const r = buildReport([], w.clock);
    expect(r).toMatchObject({ count: 0, delivered: 0, onTimePct: 0, failedFirstPct: 0, avgDeliveryHours: 0, revenue: 0 });
  });
});

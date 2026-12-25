import { HubId, FailReason, ServiceId, Shipment } from '../../core/models/types';
import { DAY, HOUR, dayStart } from '../../core/domain/ops';

export type ReportRange = 'all' | '3d' | 'today';

export const rangeStart = (range: ReportRange, clock: number): number => (range === 'all' ? 0 : range === 'today' ? dayStart(clock) : dayStart(clock) - 2 * DAY);

export const inRange = (list: Shipment[], range: ReportRange, clock: number): Shipment[] => {
  const from = rangeStart(range, clock);
  return list.filter((s) => s.createdAt >= from);
};

const late = (s: Shipment, clock: number) => (s.status === 'delivered' ? (s.pod?.at ?? clock) > s.slaAt : s.status !== 'cancelled' && s.status !== 'returned' && clock > s.slaAt);
const firstAt = (s: Shipment, status: Shipment['status']) => s.events.find((e) => e.status === status)?.at;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface Report {
  count: number;
  delivered: number;
  onTimePct: number;
  failedFirstPct: number;
  avgDeliveryHours: number;
  revenue: number;
  perDay: { day: number; count: number }[];
  byService: { service: ServiceId; count: number; revenue: number }[];
  routes: { from: HubId; to: HubId; count: number }[];
  failReasons: { reason: FailReason; count: number }[];
  hubs: { hub: HubId; created: number; delivered: number; avgTransitHours: number; late: number }[];
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

/** Pure aggregation of a (already range-filtered) shipment list. */
export function buildReport(list: Shipment[], clock: number): Report {
  const delivered = list.filter((s) => s.status === 'delivered');
  const onTime = delivered.filter((s) => (s.pod?.at ?? 0) <= s.slaAt).length;
  const attempted = list.filter((s) => s.events.some((e) => e.status === 'out-for-delivery'));
  const failedFirst = attempted.filter((s) => s.events.some((e) => e.status === 'delivery-failed')).length;
  const billable = list.filter((s) => s.status !== 'cancelled');

  const perDay = new Map<number, number>();
  for (const s of list) perDay.set(dayStart(s.createdAt), (perDay.get(dayStart(s.createdAt)) ?? 0) + 1);

  const byService = new Map<ServiceId, { count: number; revenue: number }>();
  for (const s of list) {
    const e = byService.get(s.service) ?? { count: 0, revenue: 0 };
    e.count++;
    if (s.status !== 'cancelled') e.revenue += s.fee.total;
    byService.set(s.service, e);
  }

  const routes = new Map<string, { from: HubId; to: HubId; count: number }>();
  for (const s of list) {
    const k = `${s.sender.hub}>${s.receiver.hub}`;
    const e = routes.get(k) ?? { from: s.sender.hub, to: s.receiver.hub, count: 0 };
    e.count++;
    routes.set(k, e);
  }

  const reasons = new Map<FailReason, number>();
  for (const s of list) for (const e of s.events) if (e.status === 'delivery-failed' && e.ref) reasons.set(e.ref as FailReason, (reasons.get(e.ref as FailReason) ?? 0) + 1);

  const hubs = new Map<HubId, { created: number; delivered: number; transit: number[]; late: number }>();
  const hub = (id: HubId) => hubs.get(id) ?? hubs.set(id, { created: 0, delivered: 0, transit: [], late: 0 }).get(id)!;
  for (const s of list) {
    hub(s.sender.hub).created++;
    const h = hub(s.receiver.hub);
    if (s.status === 'delivered') h.delivered++;
    if (late(s, clock)) h.late++;
    const out = firstAt(s, 'in-transit');
    const arrived = s.events.find((e) => e.status === 'at-destination-hub' && e.code !== 'sorted' && e.code !== 'rescheduled')?.at;
    if (out && arrived && arrived >= out) h.transit.push((arrived - out) / HOUR);
  }

  return {
    count: list.length,
    delivered: delivered.length,
    onTimePct: pct(onTime, delivered.length),
    failedFirstPct: pct(failedFirst, attempted.length),
    avgDeliveryHours: avg(delivered.map((s) => ((s.pod?.at ?? s.createdAt) - s.createdAt) / HOUR)),
    revenue: billable.reduce((n, s) => n + s.fee.total, 0),
    perDay: [...perDay].sort((a, b) => a[0] - b[0]).map(([day, count]) => ({ day, count })),
    byService: [...byService].map(([service, v]) => ({ service, ...v })).sort((a, b) => b.count - a.count),
    routes: [...routes.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    failReasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    hubs: [...hubs].map(([id, h]) => ({ hub: id, created: h.created, delivered: h.delivered, avgTransitHours: avg(h.transit), late: h.late })).sort((a, b) => b.created - a.created),
  };
}

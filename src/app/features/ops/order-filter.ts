import { HUB_BY_ID } from '../../core/data/hubs';
import { HubId, ServiceId, Shipment, ShipmentStatus } from '../../core/models/types';
import { HOUR } from '../../core/domain/ops';
import { ALL_STATUSES, isFinal } from '../../core/domain/status';

export type SortKey = 'id' | 'createdAt' | 'status' | 'service' | 'weight' | 'total';
export type SortDir = 'asc' | 'desc';
export const SORT_KEYS: SortKey[] = ['id', 'createdAt', 'status', 'service', 'weight', 'total'];

export interface OrderFilter {
  q: string;
  status: ShipmentStatus | '';
  service: ServiceId | '';
  from: HubId | '';
  to: HubId | '';
  cod: boolean;
  late: boolean;
}

export const EMPTY_FILTER: OrderFilter = { q: '', status: '', service: '', from: '', to: '', cod: false, late: false };

export type SlaState = 'late' | 'risk' | null;
export const RISK_WINDOW = 6 * HOUR;

/** Late = promise broken (or delivered after it); risk = still open and within 6 sim-hours of it. */
export function slaState(s: Shipment, clock: number): SlaState {
  if (s.status === 'delivered') return (s.pod?.at ?? clock) > s.slaAt ? 'late' : null;
  if (isFinal(s.status)) return null;
  if (clock > s.slaAt) return 'late';
  return s.slaAt - clock <= RISK_WINDOW ? 'risk' : null;
}

const norm = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

export function filterOrders(list: Shipment[], f: OrderFilter, clock: number): Shipment[] {
  const q = norm(f.q.trim());
  return list.filter((s) => {
    if (f.status && s.status !== f.status) return false;
    if (f.service && s.service !== f.service) return false;
    if (f.from && s.sender.hub !== f.from) return false;
    if (f.to && s.receiver.hub !== f.to) return false;
    if (f.cod && s.codIdr <= 0) return false;
    if (f.late && slaState(s, clock) !== 'late') return false;
    if (q) {
      const hay = norm([s.id, s.sender.name, s.receiver.name, HUB_BY_ID[s.sender.hub].city, HUB_BY_ID[s.receiver.hub].city].join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const STATUS_ORDER = new Map(ALL_STATUSES.map((s, i) => [s, i]));

function keyOf(s: Shipment, k: SortKey): string | number {
  switch (k) {
    case 'id': return s.id;
    case 'createdAt': return s.createdAt;
    case 'status': return STATUS_ORDER.get(s.status) ?? 0;
    case 'service': return s.service;
    case 'weight': return s.fee.chargeableKg;
    case 'total': return s.fee.total;
  }
}

/** Stable sort; ties fall back to newest first. */
export function sortOrders(list: Shipment[], key: SortKey, dir: SortDir): Shipment[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = keyOf(a, key);
    const y = keyOf(b, key);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return c * sign || b.createdAt - a.createdAt || b.id.localeCompare(a.id);
  });
}

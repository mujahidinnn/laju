import { Courier, Shipment, World } from '../../core/models/types';
import { MOTOR_MAX_KG, TaskKind, bestCourier, rankCouriers } from '../../core/domain/dispatch';
import { assignDelivery, assignPickup } from '../../core/domain/ops';

export type DropVerdict = { ok: true } | { ok: false; why: 'locked' | 'hub' | 'offline' | 'motor' | 'capacity' | 'tasks'; kg?: number };

export const isLocked = (w: Pick<World, 'clock'>, s: Shipment) => !!s.notBefore && s.notBefore > w.clock;

/** For one queue item: can each courier take it, and if not, why. */
export function verdicts(w: World, s: Shipment, kind: TaskKind): Map<string, DropVerdict> {
  const out = new Map<string, DropVerdict>();
  const place = kind === 'pickup' ? s.sender : s.receiver;
  const ranked = new Map(rankCouriers(w, s, kind).map((c) => [c.courier.id, c]));
  for (const c of w.couriers) out.set(c.id, verdictFor(w, s, kind, c, place.hub, ranked.get(c.id)));
  return out;
}

function verdictFor(w: World, s: Shipment, kind: TaskKind, c: Courier, hub: string, cand: ReturnType<typeof rankCouriers>[number] | undefined): DropVerdict {
  if (kind === 'delivery' && isLocked(w, s)) return { ok: false, why: 'locked' };
  if (c.hub !== hub) return { ok: false, why: 'hub' };
  if (c.status === 'offline' || !cand) return { ok: false, why: 'offline' };
  if (cand.fits) return { ok: true };
  if (cand.vehicle?.kind === 'motor' && (s.parcel.weightKg > MOTOR_MAX_KG || s.service === 'cargo')) return { ok: false, why: 'motor', kg: MOTOR_MAX_KG };
  const left = (cand.vehicle?.capacityKg ?? 0) - cand.weightKg;
  if (s.parcel.weightKg > left) return { ok: false, why: 'capacity', kg: Math.max(0, left) };
  return { ok: false, why: 'tasks' };
}

/** Same readiness rule the auto-dispatcher uses. */
export const isReady = (w: Pick<World, 'clock'>, s: Shipment) => w.clock >= s.readyAt && !isLocked(w, s);

/** Assigns every ready queue item to its best courier. Mutates `w`. */
export function autoAssignAll(w: World): { assigned: number; skipped: number } {
  let assigned = 0;
  let skipped = 0;
  for (const s of w.shipments) {
    const kind: TaskKind | null = s.status === 'created' ? 'pickup' : s.status === 'at-destination-hub' ? 'delivery' : null;
    if (!kind || !isReady(w, s)) continue;
    const c = bestCourier(w, s, kind);
    if (c && !(kind === 'pickup' ? assignPickup(w, s.id, c.id) : assignDelivery(w, s.id, c.id))) assigned++;
    else skipped++;
  }
  return { assigned, skipped };
}

export interface QItem {
  id: string;
  kind: TaskKind;
}

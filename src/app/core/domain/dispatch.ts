import { Courier, Shipment, Vehicle, World } from '../models/types';
import { distanceKm } from './geo';

export interface CourierLoad {
  pickups: Shipment[];
  deliveries: Shipment[];
  carried: Shipment[];
  weightKg: number;
}

export function loadOf(w: World, courierId: string): CourierLoad {
  const load: CourierLoad = { pickups: [], deliveries: [], carried: [], weightKg: 0 };
  for (const s of w.shipments) {
    if (s.pickupCourierId === courierId) {
      if (s.status === 'pickup-assigned') load.pickups.push(s);
      else if (s.status === 'picked-up') {
        load.carried.push(s);
        load.weightKg += s.parcel.weightKg;
      }
    }
    if (s.deliveryCourierId === courierId && s.status === 'out-for-delivery') {
      load.deliveries.push(s);
      load.weightKg += s.parcel.weightKg;
    }
  }
  return load;
}

export const vehicleOf = (w: World, c: Courier): Vehicle | undefined => w.vehicles.find((v) => v.id === c.vehicleId);

export interface Candidate {
  courier: Courier;
  vehicle?: Vehicle;
  distanceKm: number;
  tasks: number;
  weightKg: number;
  fits: boolean;
  score: number;
}

export type TaskKind = 'pickup' | 'delivery';

export const MOTOR_MAX_KG = 20;

/** Couriers of the right hub, ranked by how sensible it is to give them this shipment. */
export function rankCouriers(w: World, s: Shipment, kind: TaskKind): Candidate[] {
  const place = kind === 'pickup' ? s.sender : s.receiver;
  const out: Candidate[] = [];
  for (const courier of w.couriers) {
    if (courier.hub !== place.hub || courier.status === 'offline') continue;
    const vehicle = vehicleOf(w, courier);
    const load = loadOf(w, courier.id);
    const tasks = load.pickups.length + load.deliveries.length + load.carried.length;
    const capacity = vehicle?.capacityKg ?? 0;
    const heavyOnMotor = vehicle?.kind === 'motor' && (s.parcel.weightKg > MOTOR_MAX_KG || s.service === 'cargo');
    const fits = !heavyOnMotor && s.parcel.weightKg <= capacity - load.weightKg && tasks < 12;
    const dist = distanceKm(courier, place);
    out.push({ courier, vehicle, distanceKm: dist, tasks, weightKg: load.weightKg, fits, score: dist + tasks * 2.5 + (courier.status === 'break' ? 15 : 0) });
  }
  return out.sort((a, b) => Number(b.fits) - Number(a.fits) || a.score - b.score);
}

export function bestCourier(w: World, s: Shipment, kind: TaskKind): Courier | undefined {
  const top = rankCouriers(w, s, kind)[0];
  return top?.fits ? top.courier : undefined;
}

export interface NextTask {
  kind: TaskKind | 'hub';
  shipment?: Shipment;
}

/** Deliveries first, then pickups, then drop the pickups at the hub; each group nearest-neighbour. */
export function nextTask(w: World, c: Courier): NextTask | undefined {
  const load = loadOf(w, c.id);
  const nearest = (list: Shipment[], side: 'sender' | 'receiver') =>
    list.reduce<Shipment | undefined>((best, s) => (!best || distanceKm(c, s[side]) < distanceKm(c, best[side]) ? s : best), undefined);
  const delivery = nearest(load.deliveries, 'receiver');
  if (delivery) return { kind: 'delivery', shipment: delivery };
  const pickup = nearest(load.pickups, 'sender');
  if (pickup) return { kind: 'pickup', shipment: pickup };
  if (load.carried.length) return { kind: 'hub' };
  return undefined;
}

/** Deliveries and pickups in the order the courier would do them, for the task list and route preview. */
export function orderedTasks(w: World, c: Courier): { kind: TaskKind; shipment: Shipment; km: number }[] {
  const load = loadOf(w, c.id);
  const result: { kind: TaskKind; shipment: Shipment; km: number }[] = [];
  let at: { lat: number; lng: number } = c;
  const walk = (list: Shipment[], kind: TaskKind, side: 'sender' | 'receiver') => {
    const rest = [...list];
    while (rest.length) {
      let bi = 0;
      for (let i = 1; i < rest.length; i++) if (distanceKm(at, rest[i][side]) < distanceKm(at, rest[bi][side])) bi = i;
      const [s] = rest.splice(bi, 1);
      const km = distanceKm(at, s[side]);
      result.push({ kind, shipment: s, km });
      at = s[side];
    }
  };
  walk(load.deliveries, 'delivery', 'receiver');
  walk(load.pickups, 'pickup', 'sender');
  return result;
}

import { FIRST, LAST, PLATE_PREFIX, VEHICLE_MODELS } from '../data/names';
import { HUBS, HUB_BY_ID } from '../data/hubs';
import { Courier, HubId, Vehicle, VehicleKind, World } from '../models/types';
import { HOUR, WIB } from './ops';
import { Rng } from './rng';
import { DEFAULT_TARIFFS } from './tariff';
import { hourWib, randomOrder, tick } from './simulation';
import { createShipment } from './ops';

export const WORLD_VERSION = 1;
const HISTORY_DAYS = 5;

const COURIERS_PER_HUB: Record<HubId, number> = { JKT: 4, SUB: 2, BDG: 2, SMG: 1, YOG: 1, MLG: 1, DPS: 2, MDN: 2, PLM: 1, UPG: 2 };
const CAPACITY: Record<VehicleKind, number> = { motor: 30, van: 800, truck: 3500 };

export function emptyWorld(clock: number, seed = 20261225): World {
  return {
    v: WORLD_VERSION,
    clock,
    rng: seed,
    seq: 1,
    shipments: [],
    couriers: [],
    vehicles: [],
    manifests: [],
    settlements: [],
    tariffs: structuredClone(DEFAULT_TARIFFS),
    settings: { speed: 3, autoOrders: true, autoDispatch: true },
  };
}

function populateFleet(w: World, rng: Rng): void {
  let v = 1;
  let c = 1;
  const plate = (hub: HubId) => `${PLATE_PREFIX[hub]} ${rng.int(1000, 9899)} ${String.fromCharCode(65 + rng.int(0, 25))}${String.fromCharCode(65 + rng.int(0, 25))}`;
  const vehicle = (kind: VehicleKind, hub: HubId): Vehicle => {
    const odometerKm = rng.int(4000, 90000);
    const veh: Vehicle = { id: `V-${String(v++).padStart(3, '0')}`, kind, plate: plate(hub), model: rng.pick(VEHICLE_MODELS[kind]), capacityKg: CAPACITY[kind], hub, status: 'available', odometerKm, serviceDueKm: Math.ceil((odometerKm + 500) / 5000) * 5000 };
    w.vehicles.push(veh);
    return veh;
  };
  for (const hub of HUBS) {
    for (let i = 0; i < COURIERS_PER_HUB[hub.id]; i++) {
      const veh = vehicle(i === 0 ? 'van' : 'motor', hub.id);
      const courier: Courier = {
        id: `C-${String(c++).padStart(3, '0')}`,
        name: `${rng.pick(FIRST)} ${rng.pick(LAST)}`,
        phone: `0812${String(rng.int(0, 99999999)).padStart(8, '0')}`,
        hub: hub.id,
        vehicleId: veh.id,
        status: 'idle',
        lat: hub.lat,
        lng: hub.lng,
        rating: Math.round(rng.range(4.3, 4.95) * 100) / 100,
        hue: rng.int(0, 359),
        codOnHand: 0,
        serviceLeft: 0,
        deliveredTotal: rng.int(180, 2400),
        manual: false,
      };
      w.couriers.push(courier);
    }
    for (let i = 0; i < (hub.id === 'JKT' ? 3 : hub.id === 'SUB' ? 2 : 1); i++) vehicle('truck', hub.id);
  }
  const mark = w.vehicles.find((x) => x.kind === 'motor');
  if (mark) {
    mark.status = 'maintenance';
    mark.serviceDueKm = mark.odometerKm - 100;
  }
}

/** Builds the starting world by simulating a few days of operations, so the history is always consistent. */
export function createWorld(now: number = Date.now()): World {
  const w = emptyWorld(seedEnd(now) - HISTORY_DAYS * 24 * HOUR);
  const rng = new Rng(w.rng ^ 0x9e3779b9);
  populateFleet(w, rng);
  w.rng = rng.state;
  for (let i = 0; i < HISTORY_DAYS * 24 * 12; i++) tick(w, 5);
  ensureDemoMix(w);
  return w;
}

/** The history ends at `now` during working hours, otherwise at 14:00 the same working day, so first load never opens on a sleeping network. */
export function seedEnd(now: number): number {
  const wib = new Date(now + WIB);
  const h = wib.getUTCHours();
  if (h >= 9 && h < 19) return now;
  const day = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate() - (h < 9 ? 1 : 0), 14) - WIB;
  return day;
}

const count = (w: World, f: (s: World['shipments'][number]) => boolean) => w.shipments.filter(f).length;

/** Runs a little longer, if needed, so every screen has something to show on first load. */
function ensureDemoMix(w: World): void {
  const ok = () =>
    count(w, (s) => s.status === 'out-for-delivery') >= 3 &&
    count(w, (s) => s.status === 'in-transit') >= 3 &&
    count(w, (s) => s.status === 'at-destination-hub') >= 1 &&
    count(w, (s) => s.status === 'delivery-failed' && !!s.exception && !s.exception.resolved) >= 1 &&
    w.shipments.some((s) => s.status === 'delivered' && s.codIdr > 0 && !s.codSettled);
  for (let i = 0; i < 36 && !ok() && hourWib(w.clock) < 19; i++) tick(w, 5);
  const rng = new Rng(w.rng);
  const queued = count(w, (s) => s.status === 'created');
  for (let i = queued; i < 3; i++) createShipment(w, randomOrder(rng), rng, 120 + i * 20);
  w.rng = rng.state;
}

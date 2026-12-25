import { COMPLEX, FIRST, ITEMS, LAST, STREETS } from '../data/names';
import { HUBS, HUB_BY_ID } from '../data/hubs';
import { Courier, FailReason, HubId, Manifest, NewShipmentInput, ParcelKind, ServiceId, Shipment, Vehicle, World } from '../models/types';
import { bestCourier, nextTask, vehicleOf } from './dispatch';
import { distanceKm, hash01, lerp, stepToward } from './geo';
import { MIN, WIB, addEvent, assignDelivery, assignPickup, completeDelivery, completePickup, createShipment, dropAtHub, failDelivery, findShipment, reschedule, returnToSender, settleCourier } from './ops';
import { Rng } from './rng';
import { isFinal } from './status';

const SPEED_KMH = { motor: 22, van: 19, truck: 16 } as const;
const ROAD_FACTOR = 1.3;
const TRUCK_KMH = 48;
const AIR_KMH = 520;
const AIR_HANDLING_MIN = 150;
const MAX_TRUCKS_PER_HUB = 4;
const MAX_OPEN = 200;
const KEEP_ARRIVED_MANIFESTS = 40;

export const hourWib = (clock: number) => new Date(clock + WIB).getUTCHours();
export const shiftOf = (c: Courier): [number, number] => [6 + Math.floor(hash01(c.id) * 2), 20 + Math.floor(hash01(c.id + 'e') * 2)];
/** Between these hours (WIB) the whole network sleeps, so the clock is fast-forwarded to keep the demo lively. */
export const isNight = (clock: number) => hourWib(clock) >= 22 || hourWib(clock) < 6;
export const NIGHT_BOOST = 10;

/** Advances the world by `dtMin` simulated minutes. Mutates `w`. */
export function tick(w: World, dtMin: number): void {
  const rng = new Rng(w.rng);
  let left = dtMin;
  while (left > 0) {
    const d = Math.min(5, left);
    left -= d;
    w.clock += d * MIN;
    if (w.settings.autoOrders) spawnOrders(w, rng, d);
    processHubs(w, rng);
    moveManifests(w, rng);
    if (w.settings.autoDispatch) autoDispatch(w, rng);
    for (const c of w.couriers) stepCourier(w, rng, c, d);
  }
  pruneManifests(w);
  w.rng = rng.state;
}

// ---------- orders ----------

const ORDER_RATE = (h: number) => (h < 6 ? 0.4 : h < 8 ? 1.8 : h < 17 ? 4.6 : h < 20 ? 2.8 : 0.8);
const HUB_WEIGHT: Record<HubId, number> = { JKT: 0.24, SUB: 0.14, BDG: 0.1, SMG: 0.08, YOG: 0.08, MLG: 0.06, DPS: 0.08, MDN: 0.09, PLM: 0.05, UPG: 0.08 };
const KINDS: ParcelKind[] = ['document', 'fashion', 'electronics', 'food', 'fragile', 'general'];
const KIND_WEIGHT = [0.1, 0.25, 0.2, 0.15, 0.08, 0.22];
const PREFIXES = [12, 13, 21, 31, 52, 56, 57, 78, 81, 82, 85, 95, 96];

const fullName = (rng: Rng) => `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
const phone = (rng: Rng) => `08${rng.pick(PREFIXES)}${String(rng.int(0, 99999999)).padStart(8, '0')}`;
const address = (rng: Rng) => `${rng.pick(STREETS)} No. ${rng.int(1, 120)}${rng.chance(0.4) ? ', ' + rng.pick(COMPLEX) : ''}`;

function spawnOrders(w: World, rng: Rng, d: number): void {
  const open = w.shipments.reduce((n, s) => n + (isFinal(s.status) ? 0 : 1), 0);
  if (open >= MAX_OPEN) return;
  if (!rng.chance((ORDER_RATE(hourWib(w.clock)) * d) / 60)) return;
  createShipment(w, randomOrder(rng), rng, rng.int(8, 40));
}

export function randomOrder(rng: Rng): NewShipmentInput {
  const hubs = HUBS.map((h) => h.id);
  const weights = hubs.map((h) => HUB_WEIGHT[h]);
  const from = rng.weighted(hubs, weights);
  const to = rng.chance(0.28) ? from : rng.weighted(hubs.filter((h) => h !== from), hubs.filter((h) => h !== from).map((h) => HUB_WEIGHT[h]));
  const services: ServiceId[] = to === from ? ['same-day', 'express', 'regular', 'cargo'] : ['express', 'regular', 'cargo'];
  const service = rng.weighted(services, to === from ? [0.3, 0.2, 0.4, 0.1] : [0.3, 0.55, 0.15]);
  const kind: ParcelKind = service === 'cargo' ? 'general' : rng.weighted(KINDS, KIND_WEIGHT);
  const dims: Record<ParcelKind, [number, number, number, number, number]> = {
    document: [0.2, 0.6, 30, 22, 2],
    fashion: [0.4, 2.5, 35, 25, 10],
    electronics: [0.5, 5, 30, 20, 15],
    food: [1, 6, 25, 20, 15],
    fragile: [2, 8, 40, 30, 30],
    general: [1, 18, 40, 30, 25],
  };
  const [minKg, maxKg, l, wd, h] = service === 'cargo' ? [15, 140, 70, 55, 50] : dims[kind];
  const weightKg = Math.round(rng.range(minKg, maxKg) * 10) / 10;
  const valueIdr = Math.round(rng.range(kind === 'document' ? 0 : 50, kind === 'electronics' ? 5000 : 1500) / 5) * 5 * 1000;
  const cod = kind !== 'document' && rng.chance(0.35);
  return {
    service,
    sender: { name: fullName(rng), phone: phone(rng), address: address(rng), hub: from },
    receiver: { name: fullName(rng), phone: phone(rng), address: address(rng), hub: to },
    parcel: {
      kind,
      description: rng.pick(ITEMS[kind]),
      weightKg,
      lengthCm: l,
      widthCm: wd,
      heightCm: h,
      valueIdr,
      insured: kind === 'fragile' || valueIdr > 1_000_000 ? rng.chance(0.8) : rng.chance(0.15),
    },
    codIdr: cod ? Math.max(25_000, valueIdr || 150_000) : 0,
  };
}

// ---------- hubs and linehaul ----------

const modeFor = (s: Shipment): 'road' | 'air' => (s.service === 'express' && distanceKm(HUB_BY_ID[s.sender.hub], HUB_BY_ID[s.receiver.hub]) >= 600 ? 'air' : 'road');

function processHubs(w: World, rng: Rng): void {
  for (const s of w.shipments) {
    if (s.status !== 'at-origin-hub' || s.manifestId || w.clock < s.readyAt) continue;
    if (s.sender.hub === s.receiver.hub) {
      addEvent(w, s, 'at-destination-hub', { hub: s.receiver.hub, code: 'sorted' });
      s.readyAt = w.clock + rng.int(10, 40) * MIN;
      continue;
    }
    const mode = modeFor(s);
    let m = w.manifests.find((x) => x.status === 'loading' && x.from === s.sender.hub && x.to === s.receiver.hub && x.mode === mode);
    if (!m) m = openManifest(w, rng, s.sender.hub, s.receiver.hub, mode);
    m.shipmentIds.push(s.id);
    s.manifestId = m.id;
    s.events.push({ at: w.clock, status: s.status, hub: s.sender.hub, code: 'manifest-loaded', ref: m.id });
  }
}

export function openManifest(w: World, rng: Rng, from: HubId, to: HubId, mode: 'road' | 'air'): Manifest {
  const hub = HUB_BY_ID[from];
  const m: Manifest = {
    id: `MF-${from}${to}-${String(w.seq++).padStart(4, '0')}`,
    from,
    to,
    mode,
    status: 'loading',
    shipmentIds: [],
    createdAt: w.clock,
    departAt: w.clock + (mode === 'air' ? rng.int(90, 180) : rng.int(60, 150)) * MIN,
    lat: hub.lat,
    lng: hub.lng,
  };
  if (mode === 'road') m.vehicleId = pickTruck(w, from)?.id;
  w.manifests.unshift(m);
  return m;
}

function pickTruck(w: World, hub: HubId): Vehicle | undefined {
  const free = w.vehicles.find((v) => v.kind === 'truck' && v.hub === hub && v.status === 'available' && !w.manifests.some((m) => m.vehicleId === v.id && m.status !== 'arrived'));
  if (free) return free;
  const count = w.vehicles.filter((v) => v.kind === 'truck' && v.hub === hub).length;
  if (count >= MAX_TRUCKS_PER_HUB) return undefined;
  const rental: Vehicle = { id: `V-S${String(w.seq++).padStart(3, '0')}`, kind: 'truck', plate: `${plateOf(hub)} ${1000 + (w.seq * 37) % 8999} S`, model: 'Truk sewa (CDD)', capacityKg: 3500, hub, status: 'available', odometerKm: 0, serviceDueKm: 20000 };
  w.vehicles.push(rental);
  return rental;
}

const plateOf = (hub: HubId) => ({ JKT: 'B', BDG: 'D', SMG: 'H', YOG: 'AB', SUB: 'L', MLG: 'N', DPS: 'DK', MDN: 'BK', PLM: 'BG', UPG: 'DD' })[hub];

export const manifestWeight = (w: World, m: Manifest) => m.shipmentIds.reduce((sum, id) => sum + (findShipment(w, id)?.parcel.weightKg ?? 0), 0);

export function travelMinutes(m: Pick<Manifest, 'from' | 'to' | 'mode'>): number {
  const km = distanceKm(HUB_BY_ID[m.from], HUB_BY_ID[m.to]);
  return m.mode === 'air' ? (km / AIR_KMH) * 60 + AIR_HANDLING_MIN : ((km * ROAD_FACTOR) / TRUCK_KMH) * 60;
}

export function departManifest(w: World, m: Manifest): boolean {
  if (m.status !== 'loading' || !m.shipmentIds.length) return false;
  const vehicle = m.vehicleId ? w.vehicles.find((v) => v.id === m.vehicleId) : undefined;
  if (m.mode === 'road' && !vehicle) return false;
  m.status = 'departed';
  m.departedAt = w.clock;
  m.arriveAt = w.clock + Math.round(travelMinutes(m)) * MIN;
  if (vehicle) vehicle.status = 'in-use';
  for (const id of m.shipmentIds) {
    const s = findShipment(w, id);
    if (s) addEvent(w, s, 'in-transit', { hub: m.from, code: m.mode === 'air' ? 'by-air' : 'by-road', ref: m.id });
  }
  return true;
}

export function arriveManifest(w: World, rng: Rng, m: Manifest): void {
  m.status = 'arrived';
  m.arrivedAt = w.clock;
  const to = HUB_BY_ID[m.to];
  m.lat = to.lat;
  m.lng = to.lng;
  for (const id of m.shipmentIds) {
    const s = findShipment(w, id);
    if (s && s.status === 'in-transit') {
      addEvent(w, s, 'at-destination-hub', { hub: m.to });
      s.readyAt = w.clock + rng.int(20, 60) * MIN;
    }
  }
  const vehicle = w.vehicles.find((v) => v.id === m.vehicleId);
  if (vehicle) {
    vehicle.hub = m.to;
    vehicle.status = 'available';
    vehicle.odometerKm += Math.round(distanceKm(HUB_BY_ID[m.from], to) * ROAD_FACTOR);
  }
}

function moveManifests(w: World, rng: Rng): void {
  for (const m of w.manifests) {
    if (m.status === 'loading') {
      if (m.mode === 'road' && !m.vehicleId) m.vehicleId = pickTruck(w, m.from)?.id;
      const cap = m.mode === 'air' ? 600 : (w.vehicles.find((v) => v.id === m.vehicleId)?.capacityKg ?? 3000);
      const full = manifestWeight(w, m) >= cap * 0.9 || m.shipmentIds.length >= 30;
      if (w.clock >= m.departAt || full) {
        if (!m.shipmentIds.length) m.departAt = w.clock + 60 * MIN;
        else departManifest(w, m);
      }
    } else if (m.status === 'departed') {
      const total = (m.arriveAt ?? w.clock) - (m.departedAt ?? w.clock);
      const p = lerp(HUB_BY_ID[m.from], HUB_BY_ID[m.to], total ? (w.clock - (m.departedAt ?? w.clock)) / total : 1);
      m.lat = p.lat;
      m.lng = p.lng;
      if (w.clock >= (m.arriveAt ?? 0)) arriveManifest(w, rng, m);
    }
  }
}

function pruneManifests(w: World): void {
  const arrived = w.manifests.filter((m) => m.status === 'arrived');
  if (arrived.length <= KEEP_ARRIVED_MANIFESTS) return;
  const drop = new Set(arrived.slice(KEEP_ARRIVED_MANIFESTS).map((m) => m.id));
  w.manifests = w.manifests.filter((m) => !drop.has(m.id));
}

// ---------- dispatch ----------

function autoDispatch(w: World, rng: Rng): void {
  for (const s of w.shipments) {
    if (s.status === 'created' && w.clock >= s.readyAt) {
      const c = bestCourier(w, s, 'pickup');
      if (c) assignPickup(w, s.id, c.id);
    } else if (s.status === 'at-destination-hub' && w.clock >= s.readyAt && (!s.notBefore || w.clock >= s.notBefore)) {
      const c = bestCourier(w, s, 'delivery');
      if (c) assignDelivery(w, s.id, c.id);
    } else if (s.status === 'delivery-failed' && s.exception && !s.exception.resolved && w.clock - s.exception.at > 90 * MIN && rng.chance(0.06)) {
      if (s.attempts >= 3) returnToSender(w, s, true);
      else reschedule(w, s, w.clock + rng.int(60, 180) * MIN, w.clock + rng.int(60, 180) * MIN);
    }
  }
}

// ---------- couriers ----------

const FAIL_RATE = 0.11;

function targetPlace(w: World, c: Courier): { lat: number; lng: number } | null {
  if (c.targetId === 'HUB') return HUB_BY_ID[c.hub];
  const s = c.targetId ? findShipment(w, c.targetId) : undefined;
  if (!s) return null;
  if (s.status === 'pickup-assigned' && s.pickupCourierId === c.id) return s.sender;
  if (s.status === 'out-for-delivery' && s.deliveryCourierId === c.id) return s.receiver;
  return null;
}

function stepCourier(w: World, rng: Rng, c: Courier, d: number): void {
  if (!c.manual) {
    const h = hourWib(w.clock);
    const [start, end] = shiftOf(c);
    const onShift = h >= start && h < end;
    if (c.status === 'offline') {
      if (!onShift) return;
      c.status = 'idle';
    } else if (c.status === 'idle' && !onShift && !nextTask(w, c)) {
      c.status = 'offline';
      settleCourier(w, c.id);
      c.lat = HUB_BY_ID[c.hub].lat;
      c.lng = HUB_BY_ID[c.hub].lng;
      return;
    }
  }
  const kmh = SPEED_KMH[vehicleOf(w, c)?.kind ?? 'motor'];

  if (c.status === 'idle' && !c.manual) {
    const t = nextTask(w, c);
    if (!t) {
      const m = stepToward(c, HUB_BY_ID[c.hub], (kmh * d) / 60);
      c.lat = m.lat;
      c.lng = m.lng;
      return;
    }
    c.targetId = t.kind === 'hub' ? 'HUB' : t.shipment!.id;
    c.status = 'enroute';
  }

  if (c.status === 'enroute') {
    const place = targetPlace(w, c);
    if (!place) {
      c.status = 'idle';
      c.targetId = undefined;
      return;
    }
    const m = stepToward(c, place, (kmh * d) / 60);
    c.lat = m.lat;
    c.lng = m.lng;
    if (m.arrived) {
      c.status = 'service';
      c.serviceLeft = c.manual ? 0 : c.targetId === 'HUB' ? rng.int(6, 14) : rng.int(5, 14);
    }
    return;
  }

  if (c.status === 'service' && !c.manual) {
    c.serviceLeft -= d;
    if (c.serviceLeft > 0) return;
    finishTask(w, rng, c);
    c.status = 'idle';
    c.targetId = undefined;
  }
}

function finishTask(w: World, rng: Rng, c: Courier): void {
  if (c.targetId === 'HUB') {
    dropAtHub(w, rng, c);
    return;
  }
  const s = c.targetId ? findShipment(w, c.targetId) : undefined;
  if (!s) return;
  if (s.status === 'pickup-assigned') completePickup(w, s);
  else if (s.status === 'out-for-delivery') {
    if (rng.chance(FAIL_RATE)) failDelivery(w, s, rng.weighted(failReasons(s), failWeights(s)));
    else completeDelivery(w, s, autoProof(rng, s));
  }
}

const failReasons = (s: Shipment): FailReason[] => (s.codIdr > 0 ? ['absent', 'wrong-address', 'refused', 'closed', 'no-cod-cash', 'unreachable'] : ['absent', 'wrong-address', 'refused', 'closed', 'unreachable']);
const failWeights = (s: Shipment) => (s.codIdr > 0 ? [0.34, 0.12, 0.1, 0.12, 0.2, 0.12] : [0.4, 0.15, 0.12, 0.17, 0.16]);

export function randomSignature(rng: Rng): string {
  let x = rng.int(18, 30);
  let y = rng.int(60, 85);
  let d = `M${x} ${y}`;
  for (let i = 0; i < rng.int(4, 6); i++) {
    const cx = x + rng.int(10, 24);
    const cy = rng.int(18, 100);
    x += rng.int(30, 46);
    y = rng.int(35, 95);
    d += ` Q${cx} ${cy} ${x} ${y}`;
  }
  return `${d} M${rng.int(20, 40)} ${rng.int(98, 108)} L${x + 10} ${rng.int(92, 104)}`;
}

function autoProof(rng: Rng, s: Shipment) {
  const self = rng.chance(0.78);
  return {
    recipient: self ? s.receiver.name : `${rng.pick(FIRST)} ${rng.pick(LAST)}`,
    relation: self ? 'self' : rng.pick(['family', 'security', 'reception', 'neighbour']),
    signature: randomSignature(rng),
  };
}

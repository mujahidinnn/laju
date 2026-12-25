import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { FailReason, Manifest, NewShipmentInput, ProofOfDelivery, Settlement, Shipment, SimSettings, TariffTable, World } from '../models/types';
import * as ops from '../domain/ops';
import { Rng } from '../domain/rng';
import { createWorld, WORLD_VERSION } from '../domain/seed';
import { NIGHT_BOOST, arriveManifest, departManifest, isNight, tick } from '../domain/simulation';
import { DEFAULT_TARIFFS } from '../domain/tariff';
import { HUB_BY_ID } from '../data/hubs';
import { load, remove, save } from './storage';

const KEY = 'laju.world.v1';
export type Result = ops.OpError | null;

@Injectable({ providedIn: 'root' })
export class WorldStore {
  readonly world = signal<World>(this.restore());

  readonly clock = computed(() => this.world().clock);
  readonly shipments = computed(() => this.world().shipments);
  readonly couriers = computed(() => this.world().couriers);
  readonly vehicles = computed(() => this.world().vehicles);
  readonly manifests = computed(() => this.world().manifests);
  readonly settlements = computed(() => this.world().settlements);
  readonly tariffs = computed(() => this.world().tariffs);
  readonly settings = computed(() => this.world().settings);
  readonly night = computed(() => isNight(this.world().clock));

  private readonly shipmentMap = computed(() => new Map(this.world().shipments.map((s) => [s.id, s])));
  private readonly courierMap = computed(() => new Map(this.world().couriers.map((c) => [c.id, c])));
  private readonly vehicleMap = computed(() => new Map(this.world().vehicles.map((v) => [v.id, v])));

  /** Orders still waiting for a pickup courier. */
  readonly pickupQueue = computed(() => this.shipments().filter((s) => s.status === 'created'));
  /** Parcels at the destination hub waiting for a delivery courier. */
  readonly deliveryQueue = computed(() => this.shipments().filter((s) => s.status === 'at-destination-hub'));
  readonly exceptions = computed(() => this.shipments().filter((s) => s.status === 'delivery-failed' && s.exception && !s.exception.resolved));

  private saveTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    if (typeof window === 'undefined') return;
    const loop = setInterval(() => this.step(), 1000);
    const flush = () => this.saveNow();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(loop);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    });
  }

  shipment = (id: string | undefined | null): Shipment | undefined => (id ? this.shipmentMap().get(id.trim().toUpperCase()) : undefined);
  courier = (id: string | undefined | null) => (id ? this.courierMap().get(id) : undefined);
  vehicle = (id: string | undefined | null) => (id ? this.vehicleMap().get(id) : undefined);
  manifest = (id: string | undefined | null): Manifest | undefined => this.world().manifests.find((m) => m.id === id);

  // ---------- engine ----------

  private step(): void {
    const w = this.world();
    if (!w.settings.speed || (typeof document !== 'undefined' && document.hidden)) return;
    this.mutate((draft) => tick(draft, w.settings.speed * (isNight(draft.clock) ? NIGHT_BOOST : 1)), false);
  }

  /** Runs `fn` on a copy of the world, publishes the copy, and schedules a save. */
  mutate<T>(fn: (w: World, rng: Rng) => T, persist = true): T {
    const draft = structuredClone(this.world());
    const rng = new Rng(draft.rng);
    const result = fn(draft, rng);
    draft.rng = rng.state;
    this.world.set(draft);
    this.scheduleSave(persist ? 400 : 8000);
    return result;
  }

  private scheduleSave(ms: number): void {
    if (this.saveTimer && ms > 400) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), ms);
  }

  saveNow(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    save(KEY, this.world());
  }

  private restore(): World {
    const stored = typeof localStorage === 'undefined' ? null : load<World | null>(KEY, null);
    return stored && stored.v === WORLD_VERSION ? stored : createWorld();
  }

  reset(): void {
    remove(KEY);
    this.world.set(createWorld());
    this.saveNow();
  }

  // ---------- settings ----------

  setSettings(patch: Partial<SimSettings>): void {
    this.mutate((w) => void Object.assign(w.settings, patch));
  }

  setTariffs(t: TariffTable): void {
    this.mutate((w) => void (w.tariffs = t));
  }

  resetTariffs(): void {
    this.setTariffs(structuredClone(DEFAULT_TARIFFS));
  }

  // ---------- orders ----------

  createOrder(input: NewShipmentInput): Shipment | null {
    return this.mutate((w, rng) => createShipment(w, input, rng));
  }

  assignPickup = (id: string, courierId: string): Result => this.mutate((w) => ops.assignPickup(w, id, courierId));
  assignDelivery = (id: string, courierId: string): Result => this.mutate((w) => ops.assignDelivery(w, id, courierId));
  unassign = (id: string): Result => this.mutate((w) => ops.unassign(w, id));
  cancel = (id: string, note?: string): Result => this.mutate((w) => ops.cancelShipment(w, id, note));

  reschedule(id: string, notBefore: number): Result {
    return this.mutate((w) => {
      const s = ops.findShipment(w, id);
      return s ? ops.reschedule(w, s, notBefore) : 'not-found';
    });
  }

  returnToSender(id: string): Result {
    return this.mutate((w) => {
      const s = ops.findShipment(w, id);
      return s ? ops.returnToSender(w, s) : 'not-found';
    });
  }

  addNote(id: string, note: string): void {
    this.mutate((w) => {
      const s = ops.findShipment(w, id);
      if (s) s.note = note;
    });
  }

  // ---------- couriers ----------

  setManual(courierId: string, manual: boolean): void {
    if (this.courier(courierId)?.manual === manual) return;
    this.mutate((w) => {
      const c = ops.findCourier(w, courierId);
      if (!c) return;
      c.manual = manual;
      if (manual && c.status === 'offline') c.status = 'idle';
      if (!manual && c.status === 'service') c.serviceLeft = 1;
    });
  }

  setDuty(courierId: string, on: boolean): void {
    this.mutate((w) => {
      const c = ops.findCourier(w, courierId);
      if (!c) return;
      c.status = on ? 'idle' : c.targetId ? c.status : 'offline';
      if (!on && !c.targetId) ops.settleCourier(w, c.id);
    });
  }

  /** Courier app: start heading to a task. */
  startTask(courierId: string, targetId: string): void {
    this.mutate((w) => {
      const c = ops.findCourier(w, courierId);
      if (!c) return;
      c.targetId = targetId;
      c.status = 'enroute';
    });
  }

  /** Courier app: skip the drive and mark arrival at the task location. */
  arrive(courierId: string): void {
    this.mutate((w) => {
      const c = ops.findCourier(w, courierId);
      if (!c) return;
      const s = c.targetId && c.targetId !== 'HUB' ? ops.findShipment(w, c.targetId) : undefined;
      const place = c.targetId === 'HUB' ? HUB_BY_ID[c.hub] : s ? (s.status === 'out-for-delivery' ? s.receiver : s.sender) : undefined;
      if (place) {
        c.lat = place.lat;
        c.lng = place.lng;
      }
      c.status = 'service';
    });
  }

  finishPickup(id: string, note?: string, photo?: string): void {
    this.mutate((w) => {
      const s = ops.findShipment(w, id);
      if (!s || s.status !== 'pickup-assigned') return;
      const c = ops.findCourier(w, s.pickupCourierId);
      ops.completePickup(w, s, note, photo);
      if (c && c.manual) c.status = 'idle';
    });
  }

  finishDelivery(id: string, pod: Omit<ProofOfDelivery, 'at'>): void {
    this.mutate((w) => {
      const s = ops.findShipment(w, id);
      if (!s || s.status !== 'out-for-delivery') return;
      const c = ops.findCourier(w, s.deliveryCourierId);
      ops.completeDelivery(w, s, pod);
      if (c?.manual) c.status = 'idle';
    });
  }

  failDelivery(id: string, reason: FailReason, note?: string): void {
    this.mutate((w) => {
      const s = ops.findShipment(w, id);
      if (!s || s.status !== 'out-for-delivery') return;
      const c = ops.findCourier(w, s.deliveryCourierId);
      ops.failDelivery(w, s, reason, note);
      if (c?.manual) c.status = 'idle';
    });
  }

  dropAtHub(courierId: string): number {
    return this.mutate((w, rng) => {
      const c = ops.findCourier(w, courierId);
      if (!c) return 0;
      const n = ops.dropAtHub(w, rng, c);
      if (c.manual) {
        c.status = 'idle';
        c.targetId = undefined;
      }
      return n;
    });
  }

  settle(courierId: string): Settlement | null {
    return this.mutate((w) => ops.settleCourier(w, courierId));
  }

  // ---------- linehaul ----------

  departManifest(id: string): boolean {
    return this.mutate((w) => {
      const m = w.manifests.find((x) => x.id === id);
      return m ? departManifest(w, m) : false;
    });
  }

  arriveManifest(id: string): void {
    this.mutate((w, rng) => {
      const m = w.manifests.find((x) => x.id === id);
      if (m?.status === 'departed') arriveManifest(w, rng, m);
    });
  }
}

function createShipment(w: World, input: NewShipmentInput, rng: Rng): Shipment | null {
  return ops.createShipment(w, input, rng, 0);
}

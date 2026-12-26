export type HubId = 'JKT' | 'BDG' | 'SMG' | 'YOG' | 'SUB' | 'MLG' | 'DPS' | 'MDN' | 'PLM' | 'UPG';
export type ServiceId = 'same-day' | 'express' | 'regular' | 'cargo';
export type ParcelKind = 'document' | 'fashion' | 'electronics' | 'food' | 'fragile' | 'general';
export type VehicleKind = 'motor' | 'van' | 'truck';

export type ShipmentStatus =
  | 'created'
  | 'pickup-assigned'
  | 'picked-up'
  | 'at-origin-hub'
  | 'in-transit'
  | 'at-destination-hub'
  | 'out-for-delivery'
  | 'delivered'
  | 'delivery-failed'
  | 'returned'
  | 'cancelled';

export interface Hub {
  id: HubId;
  city: string;
  province: string;
  lat: number;
  lng: number;
}

export interface Party {
  name: string;
  phone: string;
  address: string;
  hub: HubId;
  lat: number;
  lng: number;
}

export interface Parcel {
  kind: ParcelKind;
  description: string;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  valueIdr: number;
  insured: boolean;
}

export interface Fee {
  chargeableKg: number;
  base: number;
  weight: number;
  insurance: number;
  codFee: number;
  discount: number;
  total: number;
}

export type EventCode = 'sorted' | 'manifest-loaded' | 'rescheduled' | 'attempt-failed' | 'cancelled-by-ops' | 'auto-return' | 'by-air' | 'by-road';

export interface TrackingEvent {
  at: number;
  status: ShipmentStatus;
  hub?: HubId;
  courierId?: string;
  /** Machine code so the text can be rendered in either language. */
  code?: EventCode;
  /** Code argument: manifest id, failure reason, etc. */
  ref?: string;
  /** Free text typed by a person. Shown as written. */
  note?: string;
}

/** Where a photo was taken. `gps` is a device fix, `sim` is an estimate used when the device gave none. */
export interface GeoTag {
  lat: number;
  lng: number;
  /** Horizontal accuracy in metres, only for `gps`. */
  accuracy?: number;
  source: 'gps' | 'sim';
}

export interface ProofOfDelivery {
  at: number;
  recipient: string;
  relation: string;
  /** SVG path data in a 300x120 box. */
  signature: string;
  /** Optional JPEG data URL, only for deliveries confirmed by a person in the courier app. */
  photo?: string;
  /** Geotag of `photo`. */
  geo?: GeoTag;
  codCollected?: number;
}

export type FailReason = 'absent' | 'wrong-address' | 'refused' | 'closed' | 'no-cod-cash' | 'unreachable';

export interface ShipmentException {
  reason: FailReason;
  at: number;
  note?: string;
  resolved: boolean;
}

export interface Shipment {
  id: string;
  createdAt: number;
  service: ServiceId;
  sender: Party;
  receiver: Party;
  parcel: Parcel;
  fee: Fee;
  codIdr: number;
  codSettled: boolean;
  status: ShipmentStatus;
  events: TrackingEvent[];
  pickupCourierId?: string;
  deliveryCourierId?: string;
  attempts: number;
  slaAt: number;
  etaAt: number;
  /** Earliest time the shipment may leave the destination hub (reschedules). */
  notBefore?: number;
  /** Sim time when ops/auto-dispatch may assign this shipment, used to keep the queue visible for a while. */
  readyAt: number;
  manifestId?: string;
  pod?: ProofOfDelivery;
  /** Photo of the parcel at pickup (JPEG data URL), only when a courier took one in the app. */
  pickupPhoto?: string;
  exception?: ShipmentException;
  note?: string;
}

export type CourierStatus = 'offline' | 'idle' | 'enroute' | 'service' | 'break';

export interface Courier {
  id: string;
  name: string;
  phone: string;
  hub: HubId;
  vehicleId: string;
  status: CourierStatus;
  lat: number;
  lng: number;
  rating: number;
  hue: number;
  /** COD cash held, not yet deposited. */
  codOnHand: number;
  /** Shipment the courier is currently heading to or serving. */
  targetId?: string;
  serviceLeft: number;
  deliveredTotal: number;
  /** True while a person drives this courier from the courier app; the simulator leaves it alone. */
  manual: boolean;
}

export type VehicleStatus = 'available' | 'in-use' | 'maintenance';

export interface Vehicle {
  id: string;
  kind: VehicleKind;
  plate: string;
  model: string;
  capacityKg: number;
  hub: HubId;
  status: VehicleStatus;
  odometerKm: number;
  serviceDueKm: number;
}

export type ManifestStatus = 'loading' | 'departed' | 'arrived';

export interface Manifest {
  id: string;
  from: HubId;
  to: HubId;
  mode: 'road' | 'air';
  vehicleId?: string;
  status: ManifestStatus;
  shipmentIds: string[];
  createdAt: number;
  departAt: number;
  departedAt?: number;
  arriveAt?: number;
  arrivedAt?: number;
  lat: number;
  lng: number;
}

export interface Settlement {
  id: string;
  courierId: string;
  at: number;
  amount: number;
  shipmentIds: string[];
}

export interface SimSettings {
  speed: number;
  autoOrders: boolean;
  autoDispatch: boolean;
}

export type TariffTable = Record<ServiceId, { base: number; perKg: number[] }>;

export interface World {
  v: number;
  clock: number;
  rng: number;
  seq: number;
  shipments: Shipment[];
  couriers: Courier[];
  vehicles: Vehicle[];
  manifests: Manifest[];
  settlements: Settlement[];
  tariffs: TariffTable;
  settings: SimSettings;
}

export interface NewShipmentInput {
  service: ServiceId;
  sender: Pick<Party, 'name' | 'phone' | 'address' | 'hub'>;
  receiver: Pick<Party, 'name' | 'phone' | 'address' | 'hub'>;
  parcel: Parcel;
  codIdr: number;
  promo?: string;
  note?: string;
}

export type Role = 'public' | 'ops' | 'courier';
export interface Session {
  role: Role;
  courierId?: string;
}

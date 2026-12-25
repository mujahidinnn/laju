import { Fee, HubId, ServiceId, TariffTable } from '../models/types';
import { HUB_BY_ID } from '../data/hubs';
import { distanceKm } from './geo';

export const SERVICES: ServiceId[] = ['same-day', 'express', 'regular', 'cargo'];
export type Zone = 0 | 1 | 2 | 3 | 4 | 5;

export const DEFAULT_TARIFFS: TariffTable = {
  'same-day': { base: 18000, perKg: [6000, 0, 0, 0, 0, 0] },
  express: { base: 15000, perKg: [7000, 14000, 22000, 32000, 44000, 56000] },
  regular: { base: 9000, perKg: [4000, 8000, 12000, 17000, 23000, 30000] },
  cargo: { base: 25000, perKg: [3000, 5000, 7500, 10500, 14000, 18000] },
};

export const PROMOS: Record<string, { rate: number; cap: number; only?: ServiceId }> = {
  LAJU10: { rate: 0.1, cap: 20000 },
  HEMAT15: { rate: 0.15, cap: 30000, only: 'regular' },
};

const SLA_HOURS: Record<ServiceId, number[]> = {
  'same-day': [8, 0, 0, 0, 0, 0],
  express: [24, 36, 48, 60, 72, 84],
  regular: [48, 72, 96, 120, 144, 168],
  cargo: [72, 96, 120, 168, 216, 264],
};

export const MAX_KG: Record<ServiceId, number> = { 'same-day': 20, express: 50, regular: 70, cargo: 1000 };
export const MIN_CHARGE_KG: Record<ServiceId, number> = { 'same-day': 1, express: 1, regular: 1, cargo: 10 };

export function zoneBetween(from: HubId, to: HubId): Zone {
  if (from === to) return 0;
  const km = distanceKm(HUB_BY_ID[from], HUB_BY_ID[to]);
  return (km <= 400 ? 1 : km <= 900 ? 2 : km <= 1600 ? 3 : km <= 2400 ? 4 : 5) as Zone;
}

export const volumetricKg = (l: number, w: number, h: number) => (l * w * h) / 6000;

export function chargeableKg(service: ServiceId, weightKg: number, l: number, w: number, h: number): number {
  const raw = Math.max(weightKg, volumetricKg(l, w, h));
  return Math.max(MIN_CHARGE_KG[service], Math.ceil(raw - 1e-9));
}

export interface QuoteInput {
  from: HubId;
  to: HubId;
  service: ServiceId;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  valueIdr: number;
  insured: boolean;
  codIdr: number;
  promo?: string;
}

export type Unavailable = 'zone' | 'weight' | 'tariff';

export function unavailableReason(tariffs: TariffTable, i: QuoteInput): Unavailable | null {
  const zone = zoneBetween(i.from, i.to);
  if (!tariffs[i.service].perKg[zone]) return i.service === 'same-day' ? 'zone' : 'tariff';
  if (chargeableKg(i.service, i.weightKg, i.lengthCm, i.widthCm, i.heightCm) > MAX_KG[i.service]) return 'weight';
  return null;
}

const round100 = (n: number) => Math.round(n / 100) * 100;

export function quote(tariffs: TariffTable, i: QuoteInput): Fee | null {
  if (unavailableReason(tariffs, i)) return null;
  const zone = zoneBetween(i.from, i.to);
  const kg = chargeableKg(i.service, i.weightKg, i.lengthCm, i.widthCm, i.heightCm);
  const t = tariffs[i.service];
  const base = t.base;
  const weight = kg * t.perKg[zone];
  const insurance = i.insured ? Math.max(2000, round100(i.valueIdr * 0.002)) : 0;
  const codFee = i.codIdr > 0 ? Math.max(2500, round100(i.codIdr * 0.025)) : 0;
  const promo = i.promo ? PROMOS[i.promo.trim().toUpperCase()] : undefined;
  const discount = promo && (!promo.only || promo.only === i.service) ? Math.min(promo.cap, round100((base + weight) * promo.rate)) : 0;
  return { chargeableKg: kg, base, weight, insurance, codFee, discount, total: base + weight + insurance + codFee - discount };
}

export function slaHours(service: ServiceId, zone: Zone): number {
  return SLA_HOURS[service][zone] || SLA_HOURS[service][0];
}

/** Typical promised range in days for display, derived from the SLA. */
export function etaDays(service: ServiceId, zone: Zone): [number, number] {
  if (service === 'same-day') return [0, 0];
  const hours = slaHours(service, zone);
  const max = Math.ceil(hours / 24);
  return [Math.max(1, max - 1), max];
}

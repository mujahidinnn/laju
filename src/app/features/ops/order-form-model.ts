import { FormControl, FormGroup } from '@angular/forms';
import { HubId, NewShipmentInput, Fee, ParcelKind, ServiceId, TariffTable } from '../../core/models/types';
import { PROMOS, QuoteInput, SERVICES, Unavailable, chargeableKg, etaDays, quote, unavailableReason, zoneBetween } from '../../core/domain/tariff';

export const PARCEL_KINDS: ParcelKind[] = ['general', 'document', 'fashion', 'electronics', 'food', 'fragile'];
export const STEPS = ['sender', 'receiver', 'parcel', 'service', 'review'] as const;

export type PartyGroup = FormGroup<{ name: FormControl<string>; phone: FormControl<string>; hub: FormControl<HubId | ''>; address: FormControl<string> }>;

export interface OrderValue {
  sender: { name: string; phone: string; hub: HubId | ''; address: string };
  receiver: { name: string; phone: string; hub: HubId | ''; address: string };
  parcel: { kind: ParcelKind; description: string; weightKg: number | null; lengthCm: number | null; widthCm: number | null; heightCm: number | null };
  pay: { service: ServiceId | ''; insured: boolean; valueIdr: number | null; cod: boolean; codIdr: number | null; promo: string; note: string };
}

export interface Offer {
  service: ServiceId;
  reason: Unavailable | null;
  fee: Fee | null;
  chargeableKg: number;
  eta: [number, number];
}

const n = (v: number | null | undefined) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function quoteInput(v: OrderValue, service: ServiceId): QuoteInput | null {
  if (!v.sender.hub || !v.receiver.hub) return null;
  return {
    from: v.sender.hub,
    to: v.receiver.hub,
    service,
    weightKg: Math.max(0.1, n(v.parcel.weightKg)),
    lengthCm: Math.max(1, n(v.parcel.lengthCm)),
    widthCm: Math.max(1, n(v.parcel.widthCm)),
    heightCm: Math.max(1, n(v.parcel.heightCm)),
    valueIdr: n(v.pay.valueIdr),
    insured: v.pay.insured,
    codIdr: v.pay.cod ? n(v.pay.codIdr) : 0,
    promo: v.pay.promo.trim() || undefined,
  };
}

export function offersFor(t: TariffTable, v: OrderValue): Offer[] {
  return SERVICES.map((service) => {
    const q = quoteInput(v, service);
    if (!q) return { service, reason: 'tariff' as const, fee: null, chargeableKg: 0, eta: [0, 0] as [number, number] };
    const reason = unavailableReason(t, q);
    return { service, reason, fee: reason ? null : quote(t, q), chargeableKg: chargeableKg(service, q.weightKg, q.lengthCm, q.widthCm, q.heightCm), eta: etaDays(service, zoneBetween(q.from, q.to)) };
  });
}

export type PromoState = { kind: 'none' } | { kind: 'unknown' } | { kind: 'wrong-service'; only: ServiceId } | { kind: 'ok'; code: string; rate: number; cap: number };

export function promoState(code: string, service: ServiceId | ''): PromoState {
  const c = code.trim().toUpperCase();
  if (!c) return { kind: 'none' };
  const p = PROMOS[c];
  if (!p) return { kind: 'unknown' };
  if (p.only && service && p.only !== service) return { kind: 'wrong-service', only: p.only };
  return { kind: 'ok', code: c, rate: p.rate, cap: p.cap };
}

export function toInput(v: OrderValue): NewShipmentInput | null {
  if (!v.sender.hub || !v.receiver.hub || !v.pay.service) return null;
  const promo = promoState(v.pay.promo, v.pay.service);
  return {
    service: v.pay.service,
    sender: { name: v.sender.name.trim(), phone: v.sender.phone.trim(), address: v.sender.address.trim(), hub: v.sender.hub },
    receiver: { name: v.receiver.name.trim(), phone: v.receiver.phone.trim(), address: v.receiver.address.trim(), hub: v.receiver.hub },
    parcel: { kind: v.parcel.kind, description: v.parcel.description.trim(), weightKg: n(v.parcel.weightKg), lengthCm: n(v.parcel.lengthCm), widthCm: n(v.parcel.widthCm), heightCm: n(v.parcel.heightCm), valueIdr: n(v.pay.valueIdr), insured: v.pay.insured },
    codIdr: v.pay.cod ? n(v.pay.codIdr) : 0,
    promo: promo.kind === 'ok' ? promo.code : undefined,
    note: v.pay.note.trim() || undefined,
  };
}

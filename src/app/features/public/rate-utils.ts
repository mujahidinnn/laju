import { Fee, ServiceId, TariffTable } from '../../core/models/types';
import { QuoteInput, SERVICES, Unavailable, Zone, etaDays, quote, slaHours, unavailableReason, zoneBetween } from '../../core/domain/tariff';

export interface Offer {
  service: ServiceId;
  zone: Zone;
  fee: Fee | null;
  reason: Unavailable | null;
  days: [number, number];
  hours: number;
}

export type OfferInput = Omit<QuoteInput, 'service'>;

/** One offer per service for the same parcel and route. */
export function buildOffers(tariffs: TariffTable, input: OfferInput): Offer[] {
  const zone = zoneBetween(input.from, input.to);
  return SERVICES.map((service) => {
    const q = { ...input, service };
    return { service, zone, fee: quote(tariffs, q), reason: unavailableReason(tariffs, q), days: etaDays(service, zone), hours: slaHours(service, zone) };
  });
}

/** Cheapest and fastest among available offers; ties keep the earlier service. */
export function pickBest(offers: Offer[]): { cheapest?: ServiceId; fastest?: ServiceId } {
  const ok = offers.filter((o): o is Offer & { fee: Fee } => !!o.fee);
  if (!ok.length) return {};
  const cheapest = ok.reduce((a, b) => (b.fee.total < a.fee.total ? b : a));
  const fastest = ok.reduce((a, b) => (b.hours < a.hours ? b : a));
  return { cheapest: cheapest.service, fastest: fastest.service };
}

export const daysText = ([a, b]: [number, number], today: string, unit: string) => (b === 0 ? today : a === b ? `${a} ${unit}` : `${a}–${b} ${unit}`);


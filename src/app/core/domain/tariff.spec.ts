import { DEFAULT_TARIFFS, PROMOS, QuoteInput, chargeableKg, etaDays, quote, unavailableReason, volumetricKg, zoneBetween } from './tariff';

const base: QuoteInput = { from: 'JKT', to: 'SUB', service: 'regular', weightKg: 2, lengthCm: 20, widthCm: 20, heightCm: 10, valueIdr: 0, insured: false, codIdr: 0 };

describe('tariff', () => {
  it('derives the zone from distance', () => {
    expect(zoneBetween('JKT', 'JKT')).toBe(0);
    expect(zoneBetween('JKT', 'BDG')).toBe(1);
    expect(zoneBetween('JKT', 'SUB')).toBe(2);
    expect(zoneBetween('JKT', 'DPS')).toBe(3);
    expect(zoneBetween('MDN', 'UPG')).toBe(5);
  });

  it('charges the larger of actual and volumetric weight, rounded up', () => {
    expect(volumetricKg(60, 50, 40)).toBe(20);
    expect(chargeableKg('regular', 2, 60, 50, 40)).toBe(20);
    expect(chargeableKg('regular', 2.2, 10, 10, 10)).toBe(3);
    expect(chargeableKg('regular', 0.2, 10, 10, 10)).toBe(1);
    expect(chargeableKg('cargo', 3, 10, 10, 10)).toBe(10);
  });

  it('adds base, weight, insurance and COD fee, then subtracts the promo', () => {
    const fee = quote(DEFAULT_TARIFFS, { ...base, weightKg: 3, insured: true, valueIdr: 1_000_000, codIdr: 200_000 })!;
    expect(fee.chargeableKg).toBe(3);
    expect(fee.base).toBe(9000);
    expect(fee.weight).toBe(3 * 12000);
    expect(fee.insurance).toBe(2000);
    expect(fee.codFee).toBe(5000);
    expect(fee.total).toBe(9000 + 36000 + 2000 + 5000);
    const promo = quote(DEFAULT_TARIFFS, { ...base, weightKg: 3, service: 'regular', promo: 'hemat15' })!;
    expect(promo.discount).toBe(Math.min(PROMOS['HEMAT15'].cap, Math.round(((promo.base + promo.weight) * 0.15) / 100) * 100));
    expect(promo.total).toBe(promo.base + promo.weight - promo.discount);
  });

  it('applies the promo only to the service it is meant for', () => {
    expect(quote(DEFAULT_TARIFFS, { ...base, service: 'express', promo: 'HEMAT15' })!.discount).toBe(0);
  });

  it('refuses same-day across cities and over-limit weights', () => {
    expect(unavailableReason(DEFAULT_TARIFFS, { ...base, service: 'same-day' })).toBe('zone');
    expect(quote(DEFAULT_TARIFFS, { ...base, service: 'same-day' })).toBeNull();
    expect(quote(DEFAULT_TARIFFS, { ...base, service: 'same-day', to: 'JKT', weightKg: 5 })).not.toBeNull();
    expect(unavailableReason(DEFAULT_TARIFFS, { ...base, service: 'express', weightKg: 60 })).toBe('weight');
  });

  it('gets more expensive with distance', () => {
    const near = quote(DEFAULT_TARIFFS, { ...base, to: 'BDG' })!.total;
    const far = quote(DEFAULT_TARIFFS, { ...base, to: 'UPG' })!.total;
    expect(far).toBeGreaterThan(near);
  });

  it('promises longer ETAs for regular than express', () => {
    expect(etaDays('regular', 3)[1]).toBeGreaterThan(etaDays('express', 3)[1]);
    expect(etaDays('same-day', 0)).toEqual([0, 0]);
  });
});

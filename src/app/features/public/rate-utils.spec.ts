import { DEFAULT_TARIFFS } from '../../core/domain/tariff';
import { OfferInput, buildOffers, daysText, pickBest } from './rate-utils';

const base: OfferInput = { from: 'JKT', to: 'SUB', weightKg: 2, lengthCm: 20, widthCm: 15, heightCm: 10, valueIdr: 0, insured: false, codIdr: 0 };

describe('rate-utils', () => {
  it('marks same-day unavailable across cities and picks best among the rest', () => {
    const offers = buildOffers(DEFAULT_TARIFFS, base);
    expect(offers.find((o) => o.service === 'same-day')?.reason).toBe('zone');
    const best = pickBest(offers);
    expect(best.cheapest).toBe('regular');
    expect(best.fastest).toBe('express');
  });
  it('same city: same-day is fastest', () => {
    expect(pickBest(buildOffers(DEFAULT_TARIFFS, { ...base, to: 'JKT' })).fastest).toBe('same-day');
  });
  it('formats day ranges', () => {
    expect(daysText([0, 0], 'today', 'd')).toBe('today');
    expect(daysText([2, 3], 'today', 'd')).toBe('2–3 d');
    expect(daysText([1, 1], 'today', 'd')).toBe('1 d');
  });
});

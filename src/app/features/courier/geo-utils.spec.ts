import { describe, expect, it } from 'vitest';
import { fmtCoord, osmUrl, simulatedFix } from './geo-utils';

describe('geo-utils', () => {
  const base = { lat: -6.2088, lng: 106.8456 };
  it('simulated fix is stable, flagged and near the base', () => {
    const a = simulatedFix(base, 'LJ1');
    expect(simulatedFix(base, 'LJ1')).toEqual(a);
    expect(simulatedFix(base, 'LJ2')).not.toEqual(a);
    expect(a.source).toBe('sim');
    expect(Math.abs(a.lat - base.lat)).toBeLessThan(0.0011);
    expect(Math.abs(a.lng - base.lng)).toBeLessThan(0.0011);
  });
  it('formats', () => {
    expect(fmtCoord(-6.2088123, 3)).toBe('-6.209');
    expect(osmUrl(base)).toContain('mlat=-6.2088');
  });
});

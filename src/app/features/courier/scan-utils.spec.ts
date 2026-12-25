import { makeResi } from '../../core/domain/resi';
import { extractResi } from './scan-utils';

describe('extractResi', () => {
  const resi = makeResi(Date.UTC(2026, 11, 25, 3), 12);

  it('reads a bare resi and a tracking URL', () => {
    expect(extractResi(resi)).toBe(resi);
    expect(extractResi(`https://laju.mujahidin.my.id/id/lacak/${resi.toLowerCase()}?x=1`)).toBe(resi);
  });

  it('rejects text without a valid resi, including mistyped check digits', () => {
    expect(extractResi('hello')).toBeNull();
    const typo = resi.slice(0, 11) + String((Number(resi[11]) + 1) % 10);
    expect(extractResi(typo)).toBeNull();
  });
});

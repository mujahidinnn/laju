import { checkResi, makeResi, parseResiList } from './resi';

describe('resi', () => {
  const clock = Date.UTC(2026, 11, 25, 3, 0, 0);

  it('builds LJ + date + counter + check digit', () => {
    const r = makeResi(clock, 17);
    expect(r).toMatch(/^LJ261225017\d$/);
    expect(checkResi(r)).toBe('ok');
  });

  it('uses Jakarta time for the date part', () => {
    expect(makeResi(Date.UTC(2026, 11, 25, 20, 0, 0), 1).slice(2, 8)).toBe('261226');
  });

  it('detects format errors and typos', () => {
    expect(checkResi('ABC')).toBe('format');
    expect(checkResi('lj12')).toBe('format');
    const r = makeResi(clock, 5);
    const typo = r.slice(0, 9) + String((Number(r[9]) + 1) % 10) + r[10] + r[11];
    expect(checkResi(typo)).toBe('checksum');
    expect(checkResi(` ${r.toLowerCase()} `)).toBe('ok');
  });

  it('splits and dedupes lists', () => {
    const a = makeResi(clock, 1);
    const b = makeResi(clock, 2);
    expect(parseResiList(`${a}, ${b} ${a.toLowerCase()}`)).toEqual([a, b]);
    expect(parseResiList('a b c d e f g', 3)).toHaveLength(3);
  });
});

const WIB = 7 * 3600 * 1000;

const checkDigit = (digits: string) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
};

/** `LJ` + yymmdd + 3 digit counter + check digit, e.g. LJ2612250017. */
export function makeResi(clock: number, counter: number): string {
  const d = new Date(clock + WIB);
  const p = (n: number) => String(n).padStart(2, '0');
  const body = `${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${String(counter % 1000).padStart(3, '0')}`;
  return `LJ${body}${checkDigit(body)}`;
}

export type ResiCheck = 'ok' | 'format' | 'checksum';

export function checkResi(input: string): ResiCheck {
  const s = input.trim().toUpperCase();
  if (!/^LJ\d{10}$/.test(s)) return 'format';
  const body = s.slice(2, 12);
  return checkDigit(body.slice(0, 9)) === Number(body[9]) ? 'ok' : 'checksum';
}

export const normalizeResi = (input: string) => input.trim().toUpperCase().replace(/\s+/g, '');

/** Splits free text ("LJ..., LJ... LJ...") into at most `max` unique resi numbers. */
export function parseResiList(text: string, max = 5): string[] {
  return [...new Set(text.split(/[\s,;]+/).map(normalizeResi).filter(Boolean))].slice(0, max);
}

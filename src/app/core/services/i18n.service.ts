import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { load, save } from './storage';

export type Lang = 'id' | 'en';
export const LANGS: { code: Lang; label: string; native: string }[] = [
  { code: 'id', label: 'ID', native: 'Bahasa Indonesia' },
  { code: 'en', label: 'EN', native: 'English' },
];
const LOCALES: Record<Lang, string> = { id: 'id-ID', en: 'en-GB' };
const TZ = 'Asia/Jakarta';

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  readonly lang = signal<Lang>(LANGS.find((l) => l.code === load<string>('laju.lang', 'id'))?.code ?? 'id');
  readonly locale = computed(() => LOCALES[this.lang()]);

  private readonly nf = computed(() => new Intl.NumberFormat(this.locale()));
  private readonly nf1 = computed(() => new Intl.NumberFormat(this.locale(), { maximumFractionDigits: 1 }));
  private readonly dateF = computed(() => new Intl.DateTimeFormat(this.locale(), { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }));
  private readonly shortF = computed(() => new Intl.DateTimeFormat(this.locale(), { timeZone: TZ, day: 'numeric', month: 'short' }));
  private readonly timeF = computed(() => new Intl.DateTimeFormat(this.locale(), { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  private readonly weekdayF = computed(() => new Intl.DateTimeFormat(this.locale(), { timeZone: TZ, weekday: 'short' }));

  constructor() {
    effect(() => {
      const root = this.document.documentElement;
      root.lang = this.lang();
      save('laju.lang', this.lang());
    });
  }

  /** Inline translation: Indonesian first, English second. */
  x(id: string, en: string): string {
    return this.lang() === 'id' ? id : en;
  }

  setLang(lang: Lang): void {
    this.lang.set(lang);
  }

  num(n: number): string {
    return this.nf().format(n);
  }

  /** One decimal at most, e.g. weights. */
  dec(n: number): string {
    return this.nf1().format(n);
  }

  idr(n: number): string {
    return `Rp\u00a0${this.nf().format(Math.round(n))}`;
  }

  /** Compact money for charts: 1,2 jt / 1.2M. */
  idrShort(n: number): string {
    const abs = Math.abs(n);
    const id = this.lang() === 'id';
    if (abs >= 1e9) return `${this.dec(n / 1e9)} ${id ? 'M' : 'B'}`;
    if (abs >= 1e6) return `${this.dec(n / 1e6)} ${id ? 'jt' : 'M'}`;
    if (abs >= 1e3) return `${this.dec(n / 1e3)} ${id ? 'rb' : 'K'}`;
    return this.num(n);
  }

  kg(n: number): string {
    return `${this.dec(n)} kg`;
  }

  km(n: number): string {
    return `${this.dec(n)} km`;
  }

  date(ms: number): string {
    return this.dateF().format(ms);
  }

  shortDate(ms: number): string {
    return this.shortF().format(ms);
  }

  time(ms: number): string {
    return `${this.timeF().format(ms)} WIB`;
  }

  clock(ms: number): string {
    return this.timeF().format(ms);
  }

  dateTime(ms: number): string {
    return `${this.date(ms)}, ${this.time(ms)}`;
  }

  weekday(ms: number): string {
    return this.weekdayF().format(ms);
  }

  /** Duration in minutes as "2 j 15 m" / "2 h 15 m". */
  duration(min: number): string {
    const m = Math.max(0, Math.round(min));
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    const r = m % 60;
    const id = this.lang() === 'id';
    if (d) return `${d} ${id ? 'hr' : 'd'} ${h} ${id ? 'j' : 'h'}`;
    if (h) return r ? `${h} ${id ? 'j' : 'h'} ${r} m` : `${h} ${id ? 'j' : 'h'}`;
    return `${r} m`;
  }

  /** How long ago / from now relative to a reference time. */
  rel(at: number, now: number): string {
    const diff = Math.round((at - now) / 60000);
    const text = this.duration(Math.abs(diff));
    if (Math.abs(diff) < 1) return this.x('baru saja', 'just now');
    return diff < 0 ? this.x(`${text} lalu`, `${text} ago`) : this.x(`${text} lagi`, `in ${text}`);
  }

  plural(n: number, id: string, one: string, many: string): string {
    return `${this.num(n)} ${this.lang() === 'id' ? id : n === 1 ? one : many}`;
  }
}

import { Component, computed, input } from '@angular/core';
import { ToneName, toneColor } from '../tone';

export interface Datum {
  label: string;
  value: number;
  tone?: ToneName;
}

@Component({
  selector: 'app-bars',
  host: { class: 'block' },
  template: `
    <ul class="space-y-2" [attr.aria-label]="label()">
      @for (d of data(); track d.label) {
        <li class="grid grid-cols-[minmax(5rem,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span class="truncate text-muted">{{ d.label }}</span>
          <span class="h-3 overflow-hidden rounded-full bg-sunken"><span class="block h-full rounded-full" [style.width.%]="pct(d.value)" [style.background]="color(d)"></span></span>
          <span class="min-w-12 text-end font-bold tabular-nums">{{ format()(d.value) }}</span>
        </li>
      }
    </ul>
  `,
})
export class BarList {
  readonly data = input.required<Datum[]>();
  readonly format = input<(n: number) => string>((n) => String(n));
  readonly label = input('');
  private readonly max = computed(() => Math.max(1, ...this.data().map((d) => d.value)));
  protected pct = (v: number) => (v / this.max()) * 100;
  protected color = (d: Datum) => toneColor(d.tone ?? 'brand');
}

@Component({
  selector: 'app-columns',
  host: { class: 'block' },
  template: `
    <div class="flex h-44 items-end gap-1.5 border-b border-line sm:gap-2" role="img" [attr.aria-label]="label() + ': ' + summary()">
      @for (d of data(); track d.label) {
        <div class="group relative flex h-full flex-1 flex-col justify-end" [title]="d.label + ': ' + format()(d.value)">
          <span class="mb-1 text-center text-[11px] font-bold tabular-nums text-muted">{{ format()(d.value) }}</span>
          <span class="block min-h-0.5 w-full rounded-t-md transition-[height]" [style.height.%]="pct(d.value) * 0.82" [style.background]="color(d)"></span>
        </div>
      }
    </div>
    <div class="mt-1 flex gap-1.5 sm:gap-2" aria-hidden="true">
      @for (d of data(); track d.label) { <span class="flex-1 truncate text-center text-[11px] text-muted">{{ d.label }}</span> }
    </div>
  `,
})
export class ColumnChart {
  readonly data = input.required<Datum[]>();
  readonly format = input<(n: number) => string>((n) => String(n));
  readonly label = input('');
  private readonly max = computed(() => Math.max(1, ...this.data().map((d) => d.value)));
  protected readonly summary = computed(() => this.data().map((d) => `${d.label} ${this.format()(d.value)}`).join(', '));
  protected pct = (v: number) => (v / this.max()) * 100;
  protected color = (d: Datum) => toneColor(d.tone ?? 'brand');
}

export interface Series {
  name: string;
  values: number[];
  tone?: ToneName;
}

@Component({
  selector: 'app-lines',
  host: { class: 'block' },
  template: `
    <svg viewBox="0 0 640 220" class="w-full" role="img" [attr.aria-label]="label() + ': ' + summary()">
      @for (g of grid(); track g.y) {
        <line x1="44" [attr.y1]="g.y" x2="632" [attr.y2]="g.y" stroke="rgb(var(--line))" stroke-width="1" />
        <text x="38" [attr.y]="g.y + 4" text-anchor="end" font-size="11" fill="rgb(var(--muted))">{{ format()(g.v) }}</text>
      }
      @for (l of labels(); track $index) {
        <text [attr.x]="x($index)" y="212" text-anchor="middle" font-size="11" fill="rgb(var(--muted))">{{ l }}</text>
      }
      @for (s of paths(); track s.name) {
        @if (s.area) { <path [attr.d]="s.area" [attr.fill]="s.color" opacity="0.1" /> }
        <path [attr.d]="s.line" fill="none" [attr.stroke]="s.color" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        @for (p of s.points; track $index) { <circle [attr.cx]="p[0]" [attr.cy]="p[1]" r="3.5" [attr.fill]="s.color" stroke="rgb(var(--surface))" stroke-width="1.5" /> }
      }
    </svg>
    @if (series().length > 1) {
      <ul class="mt-2 flex flex-wrap gap-4 text-xs text-muted">
        @for (s of series(); track s.name) { <li class="flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full" [style.background]="c(s)"></span>{{ s.name }}</li> }
      </ul>
    }
  `,
})
export class LineChart {
  readonly labels = input.required<string[]>();
  readonly series = input.required<Series[]>();
  readonly format = input<(n: number) => string>((n) => String(n));
  readonly label = input('');
  private readonly max = computed(() => {
    const m = Math.max(1, ...this.series().flatMap((s) => s.values));
    const step = Math.pow(10, Math.floor(Math.log10(m)));
    return Math.ceil(m / step) * step;
  });
  protected readonly grid = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: this.max() * f, y: 190 - f * 170 })));
  protected readonly summary = computed(() => this.series().map((s) => `${s.name}: ${s.values.map((v) => this.format()(v)).join(', ')}`).join('; '));
  protected x = (i: number) => 52 + (i * 572) / Math.max(1, this.labels().length - 1);
  protected c = (s: Series) => toneColor(s.tone ?? 'brand');
  protected readonly paths = computed(() =>
    this.series().map((s, si) => {
      const points = s.values.map((v, i) => [this.x(i), 190 - (v / this.max()) * 170] as [number, number]);
      const line = points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
      const area = si === 0 && points.length ? `${line} L${points.at(-1)![0]} 190 L${points[0][0]} 190 Z` : '';
      return { name: s.name, line, area, points, color: this.c(s) };
    }),
  );
}

@Component({
  selector: 'app-donut',
  host: { class: 'flex flex-wrap items-center gap-5' },
  template: `
    <svg viewBox="0 0 120 120" class="h-32 w-32 shrink-0 -rotate-90" role="img" [attr.aria-label]="label() + ': ' + summary()">
      <circle cx="60" cy="60" r="44" fill="none" stroke="rgb(var(--sunken))" stroke-width="18" />
      @for (a of arcs(); track a.label) {
        <circle cx="60" cy="60" r="44" fill="none" [attr.stroke]="a.color" stroke-width="18" [attr.stroke-dasharray]="a.dash" [attr.stroke-dashoffset]="a.offset" />
      }
    </svg>
    <ul class="min-w-0 flex-1 space-y-1.5 text-sm">
      @for (a of arcs(); track a.label) {
        <li class="flex items-center justify-between gap-3"><span class="flex items-center gap-2 text-muted"><span class="h-2.5 w-2.5 rounded-full" [style.background]="a.color"></span>{{ a.label }}</span><span class="font-bold tabular-nums">{{ a.pct }}%</span></li>
      }
    </ul>
  `,
})
export class Donut {
  readonly data = input.required<Datum[]>();
  readonly label = input('');
  private readonly total = computed(() => this.data().reduce((a, d) => a + d.value, 0) || 1);
  protected readonly summary = computed(() => this.data().map((d) => `${d.label} ${Math.round((d.value / this.total()) * 100)}%`).join(', '));
  protected readonly arcs = computed(() => {
    const C = 2 * Math.PI * 44;
    let acc = 0;
    return this.data().map((d) => {
      const len = (d.value / this.total()) * C;
      const arc = { label: d.label, color: toneColor(d.tone ?? 'brand'), pct: Math.round((d.value / this.total()) * 100), dash: `${Math.max(0, len - 1.5)} ${C}`, offset: -acc };
      acc += len;
      return arc;
    });
  });
}

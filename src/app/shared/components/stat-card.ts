import { Component, ElementRef, afterNextRender, computed, effect, inject, input, signal } from '@angular/core';
import { IconName } from '../icon-data';
import { ToneName, toneColor } from '../tone';

/** A number with a label. `solid` fills the tile with the tone (marketing pages); `animate` counts up once when scrolled into view. */
@Component({
  selector: 'app-stat',
  host: { class: 'block rounded-3xl p-5', '[style.background]': 'bg()', '[style.color]': 'fg()' },
  template: `
    <p class="flex items-center gap-2 text-sm font-semibold" [class.text-muted]="!solid()" [class.opacity-85]="solid()"><span class="h-2 w-2 shrink-0 rounded-full" [style.background]="solid() ? 'currentColor' : color()" aria-hidden="true"></span>{{ label() }}</p>
    <p class="num mt-2 leading-none whitespace-nowrap" [class]="big() ? 'text-xl sm:text-3xl' : 'text-4xl'">{{ shown() }}</p>
    @if (hint()) { <p class="mt-2 text-xs" [class.text-muted]="!solid()" [class.opacity-80]="solid()">{{ hint() }}</p> }
    <ng-content />
  `,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input('');
  readonly icon = input<IconName>();
  readonly tone = input<ToneName>('brand');
  readonly solid = input(false);
  readonly animate = input(false);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly shown = signal<string | number>('');
  private seen = false;
  private ran = false;

  constructor() {
    effect(() => {
      const v = this.value();
      if (!this.animate() || this.ran) this.shown.set(v);
      else if (this.seen) this.run(v);
      else this.shown.set(/^\d+%?$/.test(String(v)) ? String(v).replace(/\d+/, '0') : v);
    });
    afterNextRender(() => {
      if (!this.animate() || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.seen = this.ran = true;
        this.shown.set(this.value());
        return;
      }
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        this.seen = true;
        this.run(this.value());
      }, { threshold: 0.4 });
      io.observe(this.el);
    });
  }

  private run(v: string | number): void {
    this.ran = true;
    const m = /^(\d+)(%?)$/.exec(String(v));
    if (!m) return this.shown.set(v);
    const to = Number(m[1]);
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100);
      this.shown.set(Math.round(to * (1 - Math.pow(1 - k, 3))) + m[2]);
      if (k < 1) requestAnimationFrame(tick);
      else this.shown.set(this.value());
    };
    requestAnimationFrame(tick);
  }

  protected readonly big = computed(() => String(this.value()).length > 7);
  protected color(): string {
    return this.tone() === 'warn' ? 'rgb(var(--accent))' : toneColor(this.tone());
  }
  protected bg(): string {
    return this.solid() ? this.color() : `color-mix(in srgb, ${this.color()} 11%, rgb(var(--surface)))`;
  }
  protected fg(): string | null {
    return !this.solid() ? null : this.tone() === 'accent' ? 'rgb(var(--on-accent))' : 'rgb(var(--canvas))';
  }
}

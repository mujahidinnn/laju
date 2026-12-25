import { Component, ElementRef, afterNextRender, inject, input, model, viewChild } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';

const W = 300;
const H = 120;

/** Draw-a-signature canvas. The value is SVG path data in a 300x120 box, the same shape as the simulated signatures. */
@Component({
  selector: 'app-signature-pad',
  host: { class: 'block' },
  template: `
    <div class="relative overflow-hidden rounded-xl border border-dashed border-line bg-white">
      <canvas #cv class="block w-full touch-none" style="aspect-ratio: 5 / 2" role="img" [attr.aria-label]="label()"></canvas>
      @if (!value()) { <span class="pointer-events-none absolute inset-0 grid place-items-center text-sm text-slate-400">{{ i18n.x('Tanda tangan di sini', 'Sign here') }}</span> }
    </div>
    <button type="button" class="btn-ghost btn-sm mt-2" [disabled]="!value()" (click)="clear()">{{ i18n.x('Hapus tanda tangan', 'Clear signature') }}</button>
  `,
})
export class SignaturePad {
  protected readonly i18n = inject(I18nService);
  readonly value = model('');
  readonly label = input('Signature');
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private strokes: [number, number][][] = [];
  private current: [number, number][] | null = null;

  constructor() {
    afterNextRender(() => {
      const c = this.cv().nativeElement;
      const rect = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.max(1, Math.round(rect.width * dpr));
      c.height = Math.max(1, Math.round(rect.height * dpr));
      c.addEventListener('pointerdown', (e) => this.down(e));
      c.addEventListener('pointermove', (e) => this.move(e));
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) c.addEventListener(t, () => this.up());
    });
  }

  private point(e: PointerEvent): [number, number] {
    const r = this.cv().nativeElement.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W * 10) / 10, Math.round(((e.clientY - r.top) / r.height) * H * 10) / 10];
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    this.cv().nativeElement.setPointerCapture(e.pointerId);
    this.current = [this.point(e)];
    this.strokes.push(this.current);
    this.draw();
  }

  private move(e: PointerEvent): void {
    if (!this.current) return;
    this.current.push(this.point(e));
    this.draw();
  }

  private up(): void {
    if (!this.current) return;
    this.current = null;
    this.value.set(this.strokes.map((s) => (s.length === 1 ? `M${s[0][0]} ${s[0][1]}l0.1 0.1` : 'M' + s.map((p) => `${p[0]} ${p[1]}`).join(' L'))).join(' '));
  }

  clear(): void {
    this.strokes = [];
    this.current = null;
    this.value.set('');
    this.draw();
  }

  private draw(): void {
    const c = this.cv().nativeElement;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineWidth = 2.4 * (c.width / W);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f1b2d';
    for (const s of this.strokes) {
      ctx.beginPath();
      s.forEach((p, i) => (i ? ctx.lineTo((p[0] / W) * c.width, (p[1] / H) * c.height) : ctx.moveTo((p[0] / W) * c.width, (p[1] / H) * c.height)));
      if (s.length === 1) ctx.lineTo((s[0][0] / W) * c.width + 0.1, (s[0][1] / H) * c.height);
      ctx.stroke();
    }
  }
}

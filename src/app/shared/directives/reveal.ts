import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * Fades an element in when it scrolls into view. Elements already on screen at load, and users who prefer
 * reduced motion, are left untouched so nothing is ever hidden without a way for it to appear.
 */
@Directive({ selector: '[reveal]' })
export class Reveal {
  /** Optional delay in ms, for staggering siblings. */
  readonly reveal = input<string | number>('');

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (el.getBoundingClientRect().top < innerHeight * 0.92) return;
      const d = Number(this.reveal());
      if (d) el.style.setProperty('--d', `${d}ms`);
      el.classList.add('reveal');
      const io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          el.classList.add('is-in');
          io.disconnect();
        },
        { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
      );
      io.observe(el);
    });
  }
}

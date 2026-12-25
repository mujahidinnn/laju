import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-avatar',
  host: { class: 'inline-grid shrink-0 place-items-center rounded-full font-extrabold text-white', '[style.width.px]': 'size()', '[style.height.px]': 'size()', '[style.fontSize.px]': 'size() * 0.4', '[style.background]': 'bg()', 'aria-hidden': 'true' },
  template: `{{ initials() }}`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly hue = input(210);
  readonly size = input(32);
  protected readonly initials = computed(() => this.name().split(' ').slice(0, 2).map((p) => p[0]).join('').toUpperCase());
  protected readonly bg = computed(() => `hsl(${this.hue()} 52% 30%)`);
}

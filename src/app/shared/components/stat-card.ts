import { Component, input } from '@angular/core';
import { IconName } from '../icon-data';
import { ToneName, toneColor } from '../tone';

@Component({
  selector: 'app-stat',
  imports: [],
  host: { class: 'block rounded-3xl p-5', '[style.background]': 'tint()' },
  template: `
    <p class="flex items-center gap-2 text-sm font-semibold text-muted"><span class="h-2 w-2 shrink-0 rounded-full" [style.background]="color()" aria-hidden="true"></span>{{ label() }}</p>
    <p class="num mt-2 leading-none" [class]="big() ? 'text-3xl' : 'text-4xl'">{{ value() }}</p>
    @if (hint()) { <p class="mt-2 text-xs text-muted">{{ hint() }}</p> }
    <ng-content />
  `,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input('');
  readonly icon = input<IconName>();
  readonly tone = input<ToneName>('brand');
  protected big() { return String(this.value()).length > 7; }
  protected tint() { return `color-mix(in srgb, ${this.color()} 11%, rgb(var(--surface)))`; }
  protected color() { return this.tone() === 'warn' ? 'rgb(var(--accent))' : toneColor(this.tone()); }
}

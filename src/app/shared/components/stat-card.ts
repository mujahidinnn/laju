import { Component, input } from '@angular/core';
import { IconName } from '../icon-data';
import { ToneName, toneColor } from '../tone';
import { Icon } from './icon';

@Component({
  selector: 'app-stat',
  imports: [Icon],
  host: { class: 'card card-pad block' },
  template: `
    <div class="flex items-start justify-between gap-3">
      <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ label() }}</p>
      @if (icon(); as i) {
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl" [style.background]="'color-mix(in srgb, ' + color() + ' 16%, transparent)'" [style.color]="color()"><app-icon [name]="i" [size]="18" /></span>
      }
    </div>
    <p class="mt-2 text-2xl font-extrabold tabular-nums sm:text-3xl">{{ value() }}</p>
    @if (hint()) { <p class="mt-1 text-xs text-muted">{{ hint() }}</p> }
    <ng-content />
  `,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input('');
  readonly icon = input<IconName>();
  readonly tone = input<ToneName>('brand');
  protected color() { return toneColor(this.tone()); }
}

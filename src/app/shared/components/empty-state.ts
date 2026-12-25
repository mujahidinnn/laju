import { Component, input } from '@angular/core';
import { IconName } from '../icon-data';
import { Icon } from './icon';

@Component({
  selector: 'app-empty',
  imports: [Icon],
  host: { class: 'flex flex-col items-center gap-2 px-4 py-10 text-center' },
  template: `
    <span class="text-muted"><app-icon [name]="icon()" [size]="26" /></span>
    <p class="font-bold">{{ title() }}</p>
    @if (hint()) { <p class="max-w-sm text-sm text-muted">{{ hint() }}</p> }
    <ng-content />
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly hint = input('');
  readonly icon = input<IconName>('inbox');
}

import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { Shipment, ShipmentStatus } from '../../core/models/types';
import { IconName } from '../icon-data';
import { Icon } from './icon';

const ICON: Record<ShipmentStatus, IconName> = {
  created: 'receipt',
  'pickup-assigned': 'user',
  'picked-up': 'package',
  'at-origin-hub': 'warehouse',
  'in-transit': 'truck',
  'at-destination-hub': 'warehouse',
  'out-for-delivery': 'bike',
  delivered: 'package-check',
  'delivery-failed': 'package-x',
  returned: 'undo-2',
  cancelled: 'circle-x',
};

/** Newest event first. The public view hides internal manifest events. */
@Component({
  selector: 'app-timeline',
  imports: [Icon],
  template: `
    <ol class="relative">
      @for (e of events(); track $index; let first = $first; let last = $last) {
        <li class="relative flex gap-3 pb-5 last:pb-0">
          @if (!last) { <span class="absolute start-[17px] top-9 -bottom-0 w-px bg-line" aria-hidden="true"></span> }
          <span class="z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full border" [class]="first ? dot(e.status) : 'border-line bg-surface text-muted'"><app-icon [name]="icon(e.status)" [size]="16" /></span>
          <div class="min-w-0 pt-0.5">
            <p class="text-sm" [class.font-bold]="first">{{ labels.event(e, shipment(), audience()) }}</p>
            @if (e.note) { <p class="mt-0.5 text-sm text-muted">“{{ e.note }}”</p> }
            <p class="mt-0.5 text-xs text-muted">{{ i18n.dateTime(e.at) }}</p>
          </div>
        </li>
      }
    </ol>
  `,
})
export class Timeline {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  readonly shipment = input.required<Shipment>();
  readonly audience = input<'public' | 'ops'>('public');
  protected readonly events = computed(() => {
    const list = this.shipment().events.filter((e) => this.audience() === 'ops' || e.code !== 'manifest-loaded');
    return [...list].reverse();
  });
  protected icon = (s: ShipmentStatus) => ICON[s];
  protected dot(s: ShipmentStatus): string {
    const t = this.labels.tone(s);
    return t === 'ok' ? 'border-ok bg-ok-soft text-ok' : t === 'bad' ? 'border-bad bg-bad-soft text-bad' : t === 'warn' ? 'border-warn bg-warn-soft text-warn' : 'border-brand bg-brand-soft text-brand';
  }
}

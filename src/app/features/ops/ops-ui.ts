import { Component, input, model } from '@angular/core';
import { Courier, CourierStatus, Shipment, VehicleKind } from '../../core/models/types';
import { IconName } from '../../shared/icon-data';

export const courierTone = (s: CourierStatus): 'ok' | 'info' | 'warn' | 'neutral' => ({ idle: 'ok', enroute: 'info', service: 'warn', break: 'neutral', offline: 'neutral' })[s] as 'ok' | 'info' | 'warn' | 'neutral';
export const vehicleIcon = (k: VehicleKind | undefined): IconName => (k === 'truck' ? 'truck' : k === 'van' ? 'van' : 'bike');
export const courierMarkerTone = (c: Courier): 'ok' | 'info' | 'warn' | 'muted' => ({ idle: 'ok', enroute: 'info', service: 'warn', break: 'muted', offline: 'muted' })[c.status] as 'ok' | 'info' | 'warn' | 'muted';

/** Minutes until the SLA deadline (negative when late). */
export const slaMinutes = (s: Shipment, clock: number) => Math.round((s.slaAt - clock) / 60000);

/** Accessible on/off switch. */
@Component({
  selector: 'app-switch',
  host: { class: 'inline-flex' },
  template: `
    <button type="button" role="switch" [attr.aria-checked]="checked()" [disabled]="disabled()" class="inline-flex min-h-9 items-center gap-2.5 rounded-lg text-sm font-bold disabled:opacity-60" (click)="checked.set(!checked())">
      <span class="relative h-6 w-11 shrink-0 rounded-full border border-line transition-colors" [class]="checked() ? 'bg-brand' : 'bg-sunken'">
        <span class="absolute top-0.5 h-[18px] w-[18px] rounded-full transition-all" [class]="checked() ? 'start-[22px] bg-brand-on' : 'start-0.5 bg-muted'"></span>
      </span>
      <span>{{ label() }}</span>
    </button>
  `,
})
export class Switch {
  readonly label = input.required<string>();
  readonly checked = model(false);
  readonly disabled = input(false);
}

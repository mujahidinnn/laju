import { Component, computed, inject, input } from '@angular/core';
import { ShipmentStatus } from '../../core/models/types';
import { Labels } from '../../core/services/labels';

@Component({
  selector: 'app-status-chip',
  template: `<span [class]="'chip-' + tone()">{{ text() }}</span>`,
})
export class StatusChip {
  readonly status = input.required<ShipmentStatus>();
  private readonly labels = inject(Labels);
  protected readonly tone = computed(() => this.labels.tone(this.status()));
  protected readonly text = computed(() => this.labels.status(this.status()));
}

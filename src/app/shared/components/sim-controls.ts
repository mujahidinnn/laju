import { Component, computed, inject } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from './icon';

const SPEEDS = [0, 1, 3, 10, 30];

/** Clock and speed of the simulated world. */
@Component({
  selector: 'app-sim-controls',
  imports: [Icon],
  host: { class: 'flex items-center gap-2' },
  template: `
    <div class="hidden text-end leading-tight sm:block">
      <p class="text-[11px] font-bold uppercase tracking-wide text-muted">{{ i18n.x('Jam simulasi', 'Sim clock') }}</p>
      <p class="flex items-center justify-end gap-1 text-sm font-extrabold tabular-nums">
        @if (store.night()) { <app-icon name="moon" [size]="13" class="text-info" /> }
        {{ i18n.shortDate(store.clock()) }}, {{ i18n.time(store.clock()) }}
      </p>
    </div>
    <div class="flex overflow-hidden rounded-xl border border-line" role="group" [attr.aria-label]="i18n.x('Kecepatan simulasi', 'Simulation speed')">
      @for (s of speeds; track s) {
        <button type="button" class="grid min-h-9 min-w-9 place-items-center px-2 text-xs font-extrabold" [class]="speed() === s ? 'bg-brand text-brand-on' : 'bg-surface text-ink hover:bg-sunken'" [attr.aria-pressed]="speed() === s" [attr.aria-label]="s ? s + '×' : i18n.x('Jeda', 'Pause')" (click)="store.setSettings({ speed: s })">
          @if (s) { {{ s }}× } @else { <app-icon name="pause" [size]="14" /> }
        </button>
      }
    </div>
  `,
})
export class SimControls {
  protected readonly store = inject(WorldStore);
  protected readonly i18n = inject(I18nService);
  protected readonly speeds = SPEEDS;
  protected readonly speed = computed(() => this.store.settings().speed);
}

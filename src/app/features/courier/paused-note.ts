import { Component, inject } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';

/** Shown while the simulation clock is paused, because nothing moves on its own then. */
@Component({
  selector: 'app-paused-note',
  imports: [Icon],
  template: `
    @if (store.settings().speed === 0) {
      <p class="mb-3 flex items-start gap-2 rounded-xl border border-line bg-sunken px-3 py-2 text-sm text-muted">
        <app-icon name="pause" [size]="16" class="mt-0.5" />
        <span>{{ i18n.x('Simulasi sedang dijeda: jam dunia berhenti. Perjalanan tidak maju sendiri, tapi tombol "Saya sudah tiba" tetap berfungsi.', 'The simulation is paused: the world clock is stopped. Trips will not advance by themselves, but “I’ve arrived” still works.') }}</span>
      </p>
    }
  `,
})
export class PausedNote {
  protected readonly i18n = inject(I18nService);
  protected readonly store = inject(WorldStore);
}

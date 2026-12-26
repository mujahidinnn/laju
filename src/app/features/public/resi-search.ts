import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { AbstractControl, FormControl, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { checkResi, parseResiList } from '../../core/domain/resi';
import { ShipmentStatus } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';

const EXAMPLE_STATUSES: ShipmentStatus[] = ['in-transit', 'out-for-delivery', 'delivered'];

/** Validates one or more tracking numbers separated by comma, space or semicolon. */
export function resiListValidator(c: AbstractControl<string>): ValidationErrors | null {
  const list = parseResiList(c.value ?? '');
  if (!list.length) return { resi: { kind: 'empty', bad: '' } };
  for (const r of list) {
    const k = checkResi(r);
    if (k !== 'ok') return { resi: { kind: k, bad: r } };
  }
  return null;
}

@Component({
  selector: 'app-resi-search',
  imports: [ReactiveFormsModule, RouterLink, Icon],
  template: `
    <form (submit)="submit($event)" novalidate [attr.aria-label]="i18n.x('Lacak paket', 'Track a parcel')" role="search">
      <label class="label" [for]="id">{{ i18n.x('Nomor resi (bisa beberapa, pisahkan dengan koma)', 'Tracking number (several allowed, separate with commas)') }}</label>
      <div class="flex flex-col gap-2 sm:flex-row">
        <div class="relative flex-1">
          <app-icon name="package-search" [size]="18" class="pointer-events-none absolute start-5 top-1/2 -translate-y-1/2 text-muted" />
          <input [id]="id" class="field mono !min-h-14 !rounded-full ps-12 text-base" [formControl]="ctrl" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" placeholder="LJ2612250017" [attr.aria-invalid]="showError() ? 'true' : null" [attr.aria-describedby]="showError() ? id + '-err' : id + '-hint'" (blur)="touched = true" />
        </div>
        <button type="submit" class="btn-primary !min-h-14 sm:min-w-36"><app-icon name="search" [size]="16" />{{ i18n.x('Lacak', 'Track') }}</button>
      </div>
      @if (showError()) {
        <p class="err" [id]="id + '-err'" role="alert"><app-icon name="circle-alert" [size]="13" class="me-1 align-[-2px]" />{{ message() }}</p>
      } @else {
        <p class="mt-1 text-xs text-muted" [id]="id + '-hint'">{{ i18n.x('Format: LJ diikuti 10 digit, contoh LJ2612250017.', 'Format: LJ followed by 10 digits, e.g. LJ2612250017.') }}</p>
      }
    </form>
    @if (examples() && chips().length) {
      <div class="mt-4">
        <p class="text-xs font-bold text-muted" [id]="id + '-ex'">{{ i18n.x('Coba contoh dari jaringan yang sedang berjalan', 'Try an example from the live network') }}</p>
        <ul class="mt-2 flex flex-wrap gap-2" [attr.aria-labelledby]="id + '-ex'">
          @for (c of chips(); track c.id) {
            <li>
              <a [routerLink]="['/lacak', c.id]" class="flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-sm hover:border-ink">
                <span class="mono text-xs font-bold">{{ c.id }}</span>
                <span [class]="'chip-' + labels.tone(c.status)">{{ labels.status(c.status) }}</span>
              </a>
            </li>
          }
        </ul>
      </div>
    }
  `,
})
export class ResiSearch {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  private readonly router = inject(Router);
  readonly initial = input('');
  readonly examples = input(true);
  protected readonly id = `resi-${Math.random().toString(36).slice(2, 7)}`;
  protected readonly ctrl = new FormControl('', { nonNullable: true, validators: [resiListValidator] });
  protected touched = false;
  private submitted = false;

  constructor() {
    effect(() => {
      const v = this.initial();
      untracked(() => this.ctrl.setValue(v));
    });
  }

  protected readonly chips = computed(
    () => EXAMPLE_STATUSES.flatMap((st) => {
      const list = this.store.shipments();
      for (let i = list.length - 1; i >= 0; i--) if (list[i].status === st) return [{ id: list[i].id, status: st }];
      return [];
    }),
    { equal: (a, b) => a.map((x) => x.id + x.status).join() === b.map((x) => x.id + x.status).join() },
  );

  protected showError(): boolean {
    return this.ctrl.invalid && (this.submitted || (this.touched && !!this.ctrl.value.trim()));
  }

  protected message(): string {
    const e = this.ctrl.errors?.['resi'] as { kind: string; bad: string } | undefined;
    const x = this.i18n.x.bind(this.i18n);
    if (!e) return '';
    if (e.kind === 'empty') return x('Masukkan nomor resi dulu.', 'Enter a tracking number first.');
    if (e.kind === 'format') return x(`“${e.bad}” bukan format resi Laju. Resi diawali LJ dan diikuti 10 digit.`, `“${e.bad}” is not a Laju tracking number. It starts with LJ followed by 10 digits.`);
    return x(`“${e.bad}” tampaknya salah ketik karena digit pengecek tidak cocok. Periksa lagi nomornya.`, `“${e.bad}” looks mistyped because its check digit does not match. Please check the number.`);
  }

  protected submit(ev: Event): void {
    ev.preventDefault();
    this.submitted = true;
    this.ctrl.markAsTouched();
    if (this.ctrl.invalid) return;
    const list = parseResiList(this.ctrl.value);
    if (list.length === 1) this.router.navigate(['/lacak', list[0]]);
    else this.router.navigate(['/lacak'], { queryParams: { resi: list.join(',') } });
  }
}

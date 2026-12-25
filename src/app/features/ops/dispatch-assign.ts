import { Component, computed, inject, input, output } from '@angular/core';
import { rankCouriers } from '../../core/domain/dispatch';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { EmptyState } from '../../shared/components/empty-state';
import { Icon } from '../../shared/components/icon';
import { Modal } from '../../shared/components/modal';
import { DropVerdict, QItem, isLocked, verdicts } from './dispatch-calc';
import { courierTone, vehicleIcon } from './ops-ui';

/** Keyboard and touch alternative to dragging: pick a courier from a ranked list. */
@Component({
  selector: 'app-dispatch-assign',
  imports: [Modal, Avatar, Icon, EmptyState],
  template: `
    <app-modal [open]="!!item()" [title]="i18n.x('Tugaskan ' + (s()?.id ?? ''), 'Assign ' + (s()?.id ?? ''))" size="lg" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="closed.emit()">
      @if (s(); as s) {
        <p class="mb-3 text-sm text-muted">
          {{ item()?.kind === 'pickup' ? i18n.x('Jemput di', 'Pick up in') : i18n.x('Antar di', 'Deliver in') }} <strong class="text-ink">{{ labels.hub(hub()) }}</strong> · {{ i18n.kg(s.parcel.weightKg) }} · {{ labels.service(s.service) }}.
          {{ i18n.x('Diurutkan dari yang paling sesuai.', 'Sorted from best match.') }}
        </p>
        @if (locked()) {
          <p class="mb-3 rounded-xl bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">{{ i18n.x('Paket belum boleh diantar sampai ' + i18n.dateTime(s.notBefore!) + '.', 'This parcel cannot go out before ' + i18n.dateTime(s.notBefore!) + '.') }}</p>
        }
        @if (rows().length) {
          <ul class="space-y-2" [attr.aria-label]="i18n.x('Kandidat kurir', 'Courier candidates')">
            @for (r of rows(); track r.c.courier.id; let i = $index) {
              <li class="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3" [class.opacity-70]="!r.ok">
                <app-avatar [name]="r.c.courier.name" [hue]="r.c.courier.hue" [size]="36" />
                <div class="min-w-0 flex-1">
                  <p class="flex flex-wrap items-center gap-2 font-bold">
                    {{ r.c.courier.name }}
                    @if (r.best) { <span class="chip-ok"><app-icon name="sparkles" [size]="12" />{{ i18n.x('Disarankan', 'Recommended') }}</span> }
                    <span [class]="'chip-' + tone(r.c.courier.status)">{{ labels.courierStatus(r.c.courier.status) }}</span>
                  </p>
                  <p class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
                    <span class="inline-flex items-center gap-1"><app-icon [name]="vIcon(r.c.vehicle?.kind)" [size]="13" />{{ r.c.vehicle ? labels.vehicleKind(r.c.vehicle.kind) + ' ' + r.c.vehicle.plate : '-' }}</span>
                    <span>{{ i18n.km(r.c.distanceKm) }}</span>
                    <span>{{ i18n.plural(r.c.tasks, 'tugas', 'task', 'tasks') }}</span>
                    <span>{{ i18n.kg(r.c.weightKg) }} / {{ i18n.kg(r.c.vehicle?.capacityKg ?? 0) }}</span>
                  </p>
                  @if (r.reason) { <p class="mt-1 text-xs font-semibold text-bad">{{ r.reason }}</p> }
                </div>
                <button type="button" [class]="r.best ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'" [disabled]="!r.ok" [attr.aria-label]="i18n.x('Tugaskan ke ' + r.c.courier.name, 'Assign to ' + r.c.courier.name)" (click)="picked.emit(r.c.courier.id)">{{ i18n.x('Tugaskan', 'Assign') }}</button>
              </li>
            }
          </ul>
        } @else {
          <app-empty icon="users" [title]="i18n.x('Tidak ada kurir bertugas di hub ini', 'No courier on duty at this hub')" [hint]="i18n.x('Aktifkan kurir lewat halaman Kurir atau tunggu shift berikutnya.', 'Switch a courier on duty from the Couriers page or wait for the next shift.')" />
        }
      } @else {
        <app-empty icon="check-check" [title]="i18n.x('Paket sudah tidak ada di antrean', 'This parcel has left the queue')" />
      }
    </app-modal>
  `,
})
export class DispatchAssign {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  readonly item = input<QItem | null>(null);
  readonly picked = output<string>();
  readonly closed = output();

  protected readonly tone = courierTone;
  protected readonly vIcon = vehicleIcon;
  protected readonly s = computed(() => {
    const it = this.item();
    const s = it ? this.store.shipment(it.id) : undefined;
    const open = it?.kind === 'pickup' ? s?.status === 'created' : s?.status === 'at-destination-hub';
    return open ? s : undefined;
  });
  protected readonly hub = computed(() => (this.item()?.kind === 'pickup' ? this.s()?.sender.hub : this.s()?.receiver.hub) ?? 'JKT');
  protected readonly locked = computed(() => !!this.s() && this.item()?.kind === 'delivery' && isLocked({ clock: this.store.clock() }, this.s()!));
  protected readonly rows = computed(() => {
    const it = this.item();
    const s = this.s();
    if (!it || !s) return [];
    const w = this.store.world();
    const v = verdicts(w, s, it.kind);
    const ranked = rankCouriers(w, s, it.kind);
    const bestId = ranked.find((c) => c.fits)?.courier.id;
    return ranked.map((c) => {
      const d = v.get(c.courier.id)!;
      return { c, ok: d.ok && !this.locked(), best: c.courier.id === bestId && !this.locked(), reason: d.ok ? '' : this.why(d) };
    });
  });

  private why(d: Extract<DropVerdict, { ok: false }>): string {
    const x = this.i18n.x.bind(this.i18n);
    switch (d.why) {
      case 'motor': return x(`Motor hanya sampai ${d.kg} kg dan bukan Cargo`, `Motorbikes carry up to ${d.kg} kg and no Cargo`);
      case 'capacity': return x(`Sisa muatan ${this.i18n.kg(d.kg ?? 0)}, tidak cukup`, `Only ${this.i18n.kg(d.kg ?? 0)} of capacity left`);
      case 'tasks': return x('Sudah 12 tugas', 'Already at 12 tasks');
      case 'offline': return x('Kurir sedang tidak bertugas', 'Courier is off duty');
      case 'hub': return x('Beda hub', 'Different hub');
      default: return x('Belum boleh diantar', 'Not allowed yet');
    }
  }
}

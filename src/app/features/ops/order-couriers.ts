import { Component, computed, inject, input } from '@angular/core';
import { Shipment } from '../../core/models/types';
import { rankCouriers } from '../../core/domain/dispatch';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Avatar } from '../../shared/components/avatar';
import { Icon } from '../../shared/components/icon';

/** Courier assignment for one shipment: current courier, ranked candidates, assign and unassign. */
@Component({
  selector: 'app-order-couriers',
  imports: [Avatar, Icon],
  template: `
    <section class="card card-pad" aria-labelledby="cp-h">
      <h2 id="cp-h" class="text-lg">{{ i18n.x('Kurir', 'Courier') }}</h2>

      @for (c of current(); track c.role) {
        <div class="mt-3 flex items-center gap-3 rounded-xl bg-sunken p-3">
          <app-avatar [name]="c.courier.name" [hue]="c.courier.hue" [size]="36" />
          <div class="min-w-0 flex-1">
            <p class="text-xs font-bold uppercase tracking-wide text-muted">{{ c.role === 'pickup' ? i18n.x('Kurir jemput', 'Pickup courier') : i18n.x('Kurir antar', 'Delivery courier') }}</p>
            <p class="truncate font-bold">{{ c.courier.name }}</p>
            <p class="text-xs text-muted">{{ labels.courierStatus(c.courier.status) }} · {{ c.courier.phone }}</p>
          </div>
        </div>
      } @empty {
        <p class="mt-2 text-sm text-muted">{{ i18n.x('Belum ada kurir yang ditugaskan.', 'No courier assigned yet.') }}</p>
      }

      @if (canUnassign()) {
        <button type="button" class="btn-ghost btn-sm mt-3" [disabled]="atDoor()" (click)="unassign()"><app-icon name="undo-2" [size]="14" />{{ i18n.x('Batalkan penugasan', 'Unassign') }}</button>
        @if (atDoor()) { <p class="mt-1 text-xs text-muted">{{ i18n.x('Kurir sudah di lokasi, penugasan tidak bisa dibatalkan.', 'The courier is already at the stop, so it cannot be unassigned.') }}</p> }
      }

      @if (kind(); as k) {
        <h3 class="mt-4 text-sm">{{ k === 'pickup' ? i18n.x('Tugaskan kurir jemput', 'Assign a pickup courier') : i18n.x('Tugaskan kurir antar', 'Assign a delivery courier') }}</h3>
        @if (ready()) {
          @if (candidates().length) {
            <ul class="mt-2 divide-y divide-line" [attr.aria-label]="i18n.x('Kandidat kurir', 'Courier candidates')">
              @for (c of candidates(); track c.courier.id; let i = $index) {
                <li class="flex items-center gap-3 py-2.5">
                  <app-avatar [name]="c.courier.name" [hue]="c.courier.hue" [size]="32" />
                  <div class="min-w-0 flex-1 text-sm">
                    <p class="truncate font-bold">{{ c.courier.name }}@if (i === 0 && c.fits) { <span class="chip-ok ms-2">{{ i18n.x('Terbaik', 'Best') }}</span> }</p>
                    <p class="text-xs text-muted">{{ i18n.km(c.distanceKm) }} · {{ i18n.plural(c.tasks, 'tugas', 'task', 'tasks') }} · {{ i18n.kg(c.weightKg) }} / {{ i18n.kg(c.vehicle?.capacityKg ?? 0) }} · {{ labels.vehicleKind(c.vehicle?.kind ?? 'motor') }}</p>
                    @if (!c.fits) { <p class="text-xs font-semibold text-bad">{{ i18n.x('Tidak muat: kapasitas atau jenis kendaraan', 'Does not fit: capacity or vehicle type') }}</p> }
                  </div>
                  <button type="button" class="btn-primary btn-sm" [disabled]="!c.fits" (click)="assign(c.courier.id, c.courier.name)" [attr.aria-label]="i18n.x('Tugaskan ', 'Assign ') + c.courier.name">{{ i18n.x('Tugaskan', 'Assign') }}</button>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-2 text-sm text-muted">{{ i18n.x('Tidak ada kurir yang bertugas di kota ini saat ini.', 'No courier is on duty in this city right now.') }}</p>
          }
        } @else {
          <p class="mt-2 text-sm text-muted">{{ i18n.x('Paket masih diproses di hub. Penugasan dibuka ', 'The parcel is still being processed. Assignment opens ') }}{{ i18n.rel(s().readyAt, store.clock()) }}.</p>
        }
      }
    </section>
  `,
})
export class OrderCouriers {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  private readonly toast = inject(ToastService);
  readonly s = input.required<Shipment>({ alias: 'shipment' });

  protected readonly kind = computed(() => (this.s().status === 'created' ? 'pickup' : this.s().status === 'at-destination-hub' ? 'delivery' : null));
  protected readonly ready = computed(() => this.s().readyAt <= this.store.clock());
  protected readonly candidates = computed(() => (this.kind() ? rankCouriers(this.store.world(), this.s(), this.kind()!) : []));
  protected readonly current = computed(() => {
    const s = this.s();
    const list: { role: 'pickup' | 'delivery'; courier: NonNullable<ReturnType<WorldStore['courier']>> }[] = [];
    const p = this.store.courier(s.pickupCourierId);
    const d = this.store.courier(s.deliveryCourierId);
    if (p) list.push({ role: 'pickup', courier: p });
    if (d) list.push({ role: 'delivery', courier: d });
    return list;
  });
  protected readonly canUnassign = computed(() => this.s().status === 'pickup-assigned' || this.s().status === 'out-for-delivery');
  protected readonly atDoor = computed(() => {
    const s = this.s();
    const c = this.store.courier(s.status === 'pickup-assigned' ? s.pickupCourierId : s.deliveryCourierId);
    return !!c && c.targetId === s.id && c.status === 'service';
  });

  protected assign(courierId: string, name: string): void {
    const s = this.s();
    const err = s.status === 'created' ? this.store.assignPickup(s.id, courierId) : this.store.assignDelivery(s.id, courierId);
    this.toast.show(err ? this.i18n.x('Penugasan gagal. Status paket atau hub kurir tidak sesuai.', 'Assignment failed. The parcel status or courier hub does not match.') : this.i18n.x(`${name} ditugaskan ke ${s.id}`, `${name} assigned to ${s.id}`), err ? 'bad' : 'ok');
  }

  protected unassign(): void {
    const err = this.store.unassign(this.s().id);
    this.toast.show(err ? this.i18n.x('Tidak dapat dibatalkan: kurir sudah di lokasi.', 'Cannot unassign: the courier is already at the stop.') : this.i18n.x('Penugasan dibatalkan, paket kembali ke antrean dispatch.', 'Assignment removed, the parcel is back in the dispatch queue.'), err ? 'bad' : 'ok');
  }
}

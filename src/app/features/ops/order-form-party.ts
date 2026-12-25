import { Component, inject, input } from '@angular/core';
import { ControlContainer, ReactiveFormsModule } from '@angular/forms';
import { HUBS } from '../../core/data/hubs';
import { I18nService } from '../../core/services/i18n.service';
import { OrderField } from './order-field';
import { PartyGroup } from './order-form-model';

/** Sender or receiver fields. Reuses the parent <form [formGroup]> through ControlContainer. */
@Component({
  selector: 'app-order-party',
  imports: [ReactiveFormsModule, OrderField],
  viewProviders: [{ provide: ControlContainer, useFactory: () => inject(ControlContainer, { skipSelf: true }) }],
  template: `
    <div [formGroupName]="side()" class="grid gap-4 sm:grid-cols-2">
      <app-fld [label]="i18n.x('Nama lengkap', 'Full name')" [forId]="side() + '-name'" [control]="group().controls.name">
        <input [id]="side() + '-name'" class="field" formControlName="name" autocomplete="off" />
      </app-fld>
      <app-fld [label]="i18n.x('Nomor ponsel', 'Mobile number')" [forId]="side() + '-phone'" [control]="group().controls.phone" [hint]="i18n.x('Format 08… atau +62…', 'Format 08… or +62…')">
        <input [id]="side() + '-phone'" class="field" formControlName="phone" type="tel" inputmode="tel" autocomplete="off" />
      </app-fld>
      <app-fld [label]="i18n.x('Kota (hub)', 'City (hub)')" [forId]="side() + '-hub'" [control]="group().controls.hub">
        <select [id]="side() + '-hub'" class="field" formControlName="hub">
          <option value="">{{ i18n.x('Pilih kota', 'Choose a city') }}</option>
          @for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}, {{ h.province }}</option> }
        </select>
      </app-fld>
      <app-fld [label]="i18n.x('Alamat lengkap', 'Full address')" [forId]="side() + '-address'" [control]="group().controls.address">
        <input [id]="side() + '-address'" class="field" formControlName="address" autocomplete="off" />
      </app-fld>
    </div>
  `,
})
export class OrderParty {
  protected readonly i18n = inject(I18nService);
  protected readonly hubs = HUBS;
  readonly side = input.required<'sender' | 'receiver'>();
  readonly group = input.required<PartyGroup>();
}

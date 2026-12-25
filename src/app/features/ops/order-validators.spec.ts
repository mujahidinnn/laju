import { FormControl, FormGroup } from '@angular/forms';
import { codAmount, declaredValue, numberRange, phoneId } from './order-validators';

describe('order validators', () => {
  it('accepts Indonesian phone formats only', () => {
    for (const ok of ['081234567890', '+6281234567890', '0812-3456-7890', '08123456789']) expect(phoneId(new FormControl(ok))).toBeNull();
    for (const bad of ['12345', '0712345678', '+6512345678', '08123', 'abc']) expect(phoneId(new FormControl(bad))).toEqual({ phone: true });
  });

  it('checks ranges', () => {
    const w = numberRange(0.1, 1000);
    expect(w(new FormControl(0.05))).toEqual({ range: { min: 0.1, max: 1000 } });
    expect(w(new FormControl(1000))).toBeNull();
    expect(w(new FormControl(1001))).not.toBeNull();
    expect(numberRange(1, 200)(new FormControl(201))).not.toBeNull();
  });

  it('requires COD >= 10000 only when enabled', () => {
    const g = new FormGroup({ cod: new FormControl(false), codIdr: new FormControl<number | null>(5000) });
    g.controls.codIdr.addValidators(codAmount());
    g.controls.codIdr.updateValueAndValidity();
    expect(g.controls.codIdr.valid).toBe(true);
    g.controls.cod.setValue(true);
    g.controls.codIdr.updateValueAndValidity();
    expect(g.controls.codIdr.errors).toEqual({ min: { min: 10000 } });
    g.controls.codIdr.setValue(10000);
    expect(g.controls.codIdr.valid).toBe(true);
  });

  it('requires declared value when insured', () => {
    const g = new FormGroup({ insured: new FormControl(true), valueIdr: new FormControl<number | null>(null) });
    g.controls.valueIdr.addValidators(declaredValue());
    g.controls.valueIdr.updateValueAndValidity();
    expect(g.controls.valueIdr.errors).toEqual({ required: true });
    g.controls.valueIdr.setValue(250000);
    expect(g.controls.valueIdr.valid).toBe(true);
  });
});

import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Indonesian mobile: 08xx… or +628xx…, 10 to 13 digits in total. */
export const PHONE_RE = /^(?:\+62|0)8\d{8,11}$/;

export const phoneId: ValidatorFn = (c) => {
  const v = String(c.value ?? '').replace(/[\s-]/g, '');
  return !v || PHONE_RE.test(v) ? null : { phone: true };
};

/** Number within [min, max]; empty is left to `Validators.required`. */
export const numberRange =
  (min: number, max: number): ValidatorFn =>
  (c) => {
    if (c.value === null || c.value === '') return null;
    const n = Number(c.value);
    return Number.isFinite(n) && n >= min && n <= max ? null : { range: { min, max } };
  };

/** Applies `inner` only while the sibling boolean control `flag` is on. */
export const whenOn =
  (flag: string, inner: ValidatorFn): ValidatorFn =>
  (c: AbstractControl): ValidationErrors | null =>
    c.parent?.get(flag)?.value ? inner(c) : null;

export const requiredNumber: ValidatorFn = (c) => (c.value === null || c.value === '' || !Number.isFinite(Number(c.value)) ? { required: true } : null);

export const minNumber =
  (min: number): ValidatorFn =>
  (c) => (c.value === null || c.value === '' ? null : Number(c.value) >= min ? null : { min: { min } });

/** COD amount: at least Rp10.000 when COD is on. */
export const COD_MIN = 10_000;
export const codAmount = (flag = 'cod') => whenOn(flag, (c) => requiredNumber(c) ?? minNumber(COD_MIN)(c));

/** Declared value: required (above zero) when insured. */
export const declaredValue = (flag = 'insured') => whenOn(flag, (c) => requiredNumber(c) ?? minNumber(1)(c));

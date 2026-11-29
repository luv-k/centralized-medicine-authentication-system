import { describe, expect, it } from 'vitest';
import { EMPTY_FORM, mapServerErrors, validateBatchForm } from './batchForm';
import type { BatchFormValues } from './batchForm';
import { t } from '../strings';

const valid: BatchFormValues = {
  manufacturer_name: 'XYZ-Inc.',
  manufacturer_license_no: 'PL2046/0060',
  batch_no: '2',
  quantity: '500',
  manufactured_on: '2026-11-01',
  expires_on: '2028-11-01',
  colour: 'Titanium-Red',
};

function errorsFor(over: Partial<BatchFormValues>) {
  const result = validateBatchForm({ ...valid, ...over });
  if (result.ok) throw new Error('expected validation to fail');
  return result.errors;
}

describe('validateBatchForm', () => {
  it('accepts a valid form and builds the request body', () => {
    expect(validateBatchForm(valid)).toEqual({
      ok: true,
      payload: {
        manufacturer_name: 'XYZ-Inc.',
        manufacturer_license_no: 'PL2046/0060',
        batch_no: '2',
        manufactured_on: '2026-11-01',
        expires_on: '2028-11-01',
        quantity: 500,
        colour: 'Titanium-Red',
      },
    });
  });

  it('trims text and leaves a blank colour out', () => {
    const result = validateBatchForm({ ...valid, manufacturer_name: '  Acme  ', colour: '   ' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.manufacturer_name).toBe('Acme');
      expect('colour' in result.payload).toBe(false);
    }
  });

  it('requires the text fields and the dates', () => {
    const errors = validateBatchForm(EMPTY_FORM);
    expect(errors.ok).toBe(false);
    if (!errors.ok) {
      for (const field of ['manufacturer_name', 'manufacturer_license_no', 'batch_no', 'quantity', 'manufactured_on', 'expires_on'] as const) {
        expect(errors.errors[field]).toBe(t.admin.create.errors.required);
      }
      expect(errors.errors.colour).toBeUndefined();
    }
  });

  it.each(['0', '5001', '12.5', 'abc', '-3', '99999999999999999999'])('rejects quantity %s', (quantity) => {
    expect(errorsFor({ quantity }).quantity).toBe(t.admin.create.errors.quantity);
  });

  it('accepts the quantity limits 1 and 5000', () => {
    expect(validateBatchForm({ ...valid, quantity: '1' }).ok).toBe(true);
    expect(validateBatchForm({ ...valid, quantity: '5000' }).ok).toBe(true);
  });

  it('rejects dates that do not exist', () => {
    expect(errorsFor({ manufactured_on: '2026-02-30' }).manufactured_on).toBe(t.admin.create.errors.date);
    expect(errorsFor({ expires_on: '01/11/2028' }).expires_on).toBe(t.admin.create.errors.date);
  });

  it('requires the expiry date to be later than the manufacture date', () => {
    expect(errorsFor({ expires_on: '2026-11-01' }).expires_on).toBe(t.admin.create.errors.expiryAfter);
    expect(errorsFor({ expires_on: '2026-10-31' }).expires_on).toBe(t.admin.create.errors.expiryAfter);
  });

  it('enforces the same maximum lengths as the backend', () => {
    expect(errorsFor({ manufacturer_name: 'a'.repeat(201) }).manufacturer_name).toBe(t.admin.create.errors.tooLong(200));
    expect(errorsFor({ batch_no: 'a'.repeat(101) }).batch_no).toBe(t.admin.create.errors.tooLong(100));
    expect(errorsFor({ colour: 'a'.repeat(101) }).colour).toBe(t.admin.create.errors.tooLong(100));
    expect(validateBatchForm({ ...valid, manufacturer_name: 'a'.repeat(200) }).ok).toBe(true);
  });
});

describe('mapServerErrors', () => {
  it('maps known fields and form-level messages', () => {
    const mapped = mapServerErrors({
      quantity: 'Input should be less than or equal to 5000',
      _form: 'Value error, expires_on must be later than manufactured_on',
    });
    expect(mapped.errors).toEqual({ quantity: 'Input should be less than or equal to 5000' });
    expect(mapped.form).toBe('expires_on must be later than manufactured_on');
  });

  it('handles no errors', () => {
    expect(mapServerErrors(undefined)).toEqual({ errors: {}, form: null });
  });
});
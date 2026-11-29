import type { BatchCreateInput } from '../api/types';
import { t } from '../strings';

export const FIELD_ORDER = [
  'manufacturer_name',
  'manufacturer_license_no',
  'batch_no',
  'quantity',
  'manufactured_on',
  'expires_on',
  'colour',
] as const;

export type BatchField = (typeof FIELD_ORDER)[number];
export type BatchFormValues = Record<BatchField, string>;
export type BatchFormErrors = Partial<Record<BatchField | '_form', string>>;

export const MAX_QUANTITY = 5000;
const MAX_LENGTH = { manufacturer_name: 200, manufacturer_license_no: 100, batch_no: 100, colour: 100 } as const;

export const EMPTY_FORM: BatchFormValues = {
  manufacturer_name: '',
  manufacturer_license_no: '',
  batch_no: '',
  quantity: '',
  manufactured_on: '',
  expires_on: '',
  colour: '',
};

/** "2026-02-30" is rejected (not a real day). Returns milliseconds, or null. */
function parseIsoDate(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  return check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === d ? ms : null;
}

export type ValidationResult =
  | { ok: true; payload: BatchCreateInput }
  | { ok: false; errors: BatchFormErrors };

/** The same rules as the backend: required text, quantity 1 to 5000, expiry later than manufacture. */
export function validateBatchForm(values: BatchFormValues): ValidationResult {
  const e = t.admin.create.errors;
  const v: BatchFormValues = {
    manufacturer_name: values.manufacturer_name.trim(),
    manufacturer_license_no: values.manufacturer_license_no.trim(),
    batch_no: values.batch_no.trim(),
    quantity: values.quantity.trim(),
    manufactured_on: values.manufactured_on.trim(),
    expires_on: values.expires_on.trim(),
    colour: values.colour.trim(),
  };
  const errors: BatchFormErrors = {};

  for (const field of ['manufacturer_name', 'manufacturer_license_no', 'batch_no'] as const) {
    if (!v[field]) errors[field] = e.required;
    else if (v[field].length > MAX_LENGTH[field]) errors[field] = e.tooLong(MAX_LENGTH[field]);
  }
  if (v.colour.length > MAX_LENGTH.colour) errors.colour = e.tooLong(MAX_LENGTH.colour);

  if (!/^\d+$/.test(v.quantity)) {
    errors.quantity = v.quantity ? e.quantity : e.required;
  } else {
    const n = Number(v.quantity);
    if (n < 1 || n > MAX_QUANTITY) errors.quantity = e.quantity;
  }

  const made = parseIsoDate(v.manufactured_on);
  const expires = parseIsoDate(v.expires_on);
  if (made === null) errors.manufactured_on = v.manufactured_on ? e.date : e.required;
  if (expires === null) errors.expires_on = v.expires_on ? e.date : e.required;
  if (made !== null && expires !== null && expires <= made) errors.expires_on = e.expiryAfter;

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const payload: BatchCreateInput = {
    manufacturer_name: v.manufacturer_name,
    manufacturer_license_no: v.manufacturer_license_no,
    batch_no: v.batch_no,
    manufactured_on: v.manufactured_on,
    expires_on: v.expires_on,
    quantity: Number(v.quantity),
  };
  if (v.colour) payload.colour = v.colour;
  return { ok: true, payload };
}

/** Turn the server's 422 field errors into form errors. */
export function mapServerErrors(fieldErrors: Record<string, string> | undefined): {
  errors: BatchFormErrors;
  form: string | null;
} {
  const errors: BatchFormErrors = {};
  const loose: string[] = [];
  for (const [key, message] of Object.entries(fieldErrors ?? {})) {
    const clean = message.replace(/^Value error,\s*/i, '');
    if ((FIELD_ORDER as readonly string[]).includes(key)) errors[key as BatchField] = clean;
    else loose.push(clean);
  }
  return { errors, form: loose.length > 0 ? loose.join(' ') : null };
}
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { asApiError, createBatch } from '../../api/admin';
import type { QrZip } from '../../api/admin';
import { ButtonLink } from '../../admin/ButtonLink';
import { Alert, Button, Card, Input } from '../../components/ui';
import { EMPTY_FORM, FIELD_ORDER, mapServerErrors, validateBatchForm } from '../../lib/batchForm';
import type { BatchField, BatchFormErrors, BatchFormValues } from '../../lib/batchForm';
import { saveBlob } from '../../lib/download';
import { formatNumber } from '../../lib/format';
import { t } from '../../strings';

type Status = 'idle' | 'working' | 'done';

interface Done {
  file: QrZip;
  packs: number;
}

const fieldId = (field: BatchField): string => `batch-${field}`;

export default function CreateBatch() {
  const [values, setValues] = useState<BatchFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<BatchFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const submitting = useRef(false);
  const working = status === 'working';
  const f = t.admin.create;

  useEffect(() => {
    if (!working) return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [working]);

  function change(field: BatchField) {
    return (e: ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setValues((v) => ({ ...v, [field]: value }));
      setErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
    };
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting.current) return; // no double submit
    setFormError(null);

    const checked = validateBatchForm(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      const first = FIELD_ORDER.find((field) => checked.errors[field]);
      if (first) document.getElementById(fieldId(first))?.focus();
      return;
    }

    submitting.current = true;
    setErrors({});
    setElapsed(0);
    setStatus('working');
    try {
      const file = await createBatch(checked.payload);
      saveBlob(file.blob, file.filename);
      setDone({ file, packs: file.productCount ?? checked.payload.quantity });
      setStatus('done');
    } catch (err) {
      setStatus('idle');
      const apiError = asApiError(err);
      switch (apiError.kind) {
        case 'unauthorized':
          break; // the session has ended; the guard sends the admin back to sign in
        case 'conflict':
          setErrors({ batch_no: f.conflict });
          break;
        case 'validation': {
          const mapped = mapServerErrors(apiError.fieldErrors);
          setErrors(mapped.errors);
          setFormError(mapped.form ?? (Object.keys(mapped.errors).length > 0 ? null : apiError.message));
          break;
        }
        default:
          setFormError(apiError.message);
      }
    } finally {
      submitting.current = false;
    }
  }

  function createAnother() {
    setValues({
      ...EMPTY_FORM,
      manufacturer_name: values.manufacturer_name,
      manufacturer_license_no: values.manufacturer_license_no,
    });
    setErrors({});
    setFormError(null);
    setDone(null);
    setStatus('idle');
  }

  if (status === 'done' && done) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <Card className="space-y-4">
          <Alert tone="success" title={f.successTitle}>
            {f.downloadStarted}
          </Alert>
          <dl className="space-y-2 text-base">
            <div className="flex gap-4">
              <dt className="w-28 shrink-0 text-slate-700">{f.summary.batchId}</dt>
              <dd className="font-semibold text-slate-900">{done.file.batchId ?? '–'}</dd>
            </div>
            <div className="flex gap-4">
              <dt className="w-28 shrink-0 text-slate-700">{f.summary.packs}</dt>
              <dd className="font-semibold text-slate-900">{formatNumber(done.packs)}</dd>
            </div>
            <div className="flex gap-4">
              <dt className="w-28 shrink-0 text-slate-700">{f.summary.file}</dt>
              <dd className="break-all font-semibold text-slate-900">{done.file.filename}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => saveBlob(done.file.blob, done.file.filename)}>{f.downloadAgain}</Button>
            <Button variant="secondary" onClick={createAnother}>
              {f.createAnother}
            </Button>
            <ButtonLink to="/admin/batches">{f.viewBatches}</ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  const quantityNumber = /^\d+$/.test(values.quantity.trim()) ? Number(values.quantity.trim()) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">{f.title}</h1>
        <p className="mt-2 text-lg text-slate-700">{f.intro}</p>
        <p className="mt-1 text-sm text-slate-700">{f.secretNote}</p>
      </div>

      <Card>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Input
              id={fieldId('manufacturer_name')}
              label={f.fields.manufacturer_name}
              value={values.manufacturer_name}
              onChange={change('manufacturer_name')}
              error={errors.manufacturer_name}
              disabled={working}
              autoComplete="off"
            />
            <Input
              id={fieldId('manufacturer_license_no')}
              label={f.fields.manufacturer_license_no}
              hint={f.hints.license}
              value={values.manufacturer_license_no}
              onChange={change('manufacturer_license_no')}
              error={errors.manufacturer_license_no}
              disabled={working}
              autoComplete="off"
            />
            <Input
              id={fieldId('batch_no')}
              label={f.fields.batch_no}
              value={values.batch_no}
              onChange={change('batch_no')}
              error={errors.batch_no}
              disabled={working}
              autoComplete="off"
            />
            <Input
              id={fieldId('quantity')}
              label={f.fields.quantity}
              hint={f.hints.quantity}
              inputMode="numeric"
              value={values.quantity}
              onChange={change('quantity')}
              error={errors.quantity}
              disabled={working}
              autoComplete="off"
            />
            <Input
              id={fieldId('manufactured_on')}
              label={f.fields.manufactured_on}
              type="date"
              value={values.manufactured_on}
              onChange={change('manufactured_on')}
              error={errors.manufactured_on}
              disabled={working}
            />
            <Input
              id={fieldId('expires_on')}
              label={f.fields.expires_on}
              type="date"
              value={values.expires_on}
              onChange={change('expires_on')}
              error={errors.expires_on}
              disabled={working}
            />
            <Input
              id={fieldId('colour')}
              label={f.fields.colour}
              value={values.colour}
              onChange={change('colour')}
              error={errors.colour}
              disabled={working}
              autoComplete="off"
            />
          </div>

          {formError && <Alert tone="danger">{formError}</Alert>}
          {working && (
            <Alert tone="info" title={f.working(quantityNumber, elapsed)}>
              {f.workingNote}
            </Alert>
          )}

          <Button type="submit" fullWidth loading={working}>
            {f.submit}
          </Button>
        </form>
      </Card>
    </div>
  );
}
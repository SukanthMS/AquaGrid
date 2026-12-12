import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Plus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { InputField, SelectField } from '../../components/common/FormFields';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate, formatVolumeM3 } from '../../utils/formatters';

const readingSchema = z.object({
  meterId: z.string().min(1, 'Select a meter'),
  readingValue: z.coerce.number().min(0, 'Reading must be 0 or greater'),
  unit: z.enum(['M3', 'LITRES']),
  recordedAt: z.string().optional(),
  isCorrection: z.boolean().optional(),
  correctionReason: z.string().optional(),
  notes: z.string().optional(),
});

export const MeterReadingsPage = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [meters, setMeters] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState('');
  const [meterFilter, setMeterFilter] = useState('');
  const [page, setPage] = useState(1);

  const [manualOpen, setManualOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvUploading, setCsvUploading] = useState(false);
  const [csvResult, setCsvResult] = useState(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(readingSchema),
    defaultValues: { unit: 'M3', isCorrection: false },
  });

  const isCorrection = watch('isCorrection');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/readings', {
        params: {
          page,
          limit: 20,
          source: sourceFilter || undefined,
          meterId: meterFilter || undefined,
        },
      });
      setRows(res.data.data || []);
      setMeta(res.data.meta);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, sourceFilter, meterFilter]);

  useEffect(() => {
    api
      .get('/meters?limit=200')
      .then((res) => setMeters(res.data.data || []))
      .catch(() => {});
  }, []);

  const onSubmitReading = async (values) => {
    try {
      await api.post('/readings', {
        ...values,
        recordedAt: values.recordedAt ? new Date(values.recordedAt).toISOString() : undefined,
      });
      toast.success('Meter reading recorded');
      setManualOpen(false);
      reset({ unit: 'M3', isCorrection: false });
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onUploadCsv = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      toast.error('Please select a CSV file');
      return;
    }
    setCsvUploading(true);
    setCsvResult(null);
    try {
      const formData = new FormData();
      formData.append('file', csvFile);
      const res = await api.post('/readings/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setCsvResult(res.data.data);
      toast.success(res.data.message);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setCsvUploading(false);
    }
  };

  const downloadSampleCsv = () => {
    const sampleCode = meters[0]?.meterCode || 'MTR-A101';
    const nextVal = ((meters[0]?.currentReadingM3 || 100) + 1.5).toFixed(2);
    const csv = `meterCode,readingValue,unit,recordedAt,notes\n${sampleCode},${nextVal},M3,${new Date().toISOString()},Routine reading`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aquagrid-readings-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = [
    {
      key: 'meter',
      label: 'Meter',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
            {r.meterId?.meterCode || '—'}
          </p>
          <p className="text-xs text-slate-500">
            {r.buildingId?.name || ''} {r.householdId ? `• ${r.householdId.householdNumber}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'reading',
      label: 'Prev → Current',
      render: (r) => (
        <span>
          {r.previousReadingM3} → <strong>{formatVolumeM3(r.readingValueM3)}</strong>
        </span>
      ),
    },
    {
      key: 'consumptionM3',
      label: 'Consumption',
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sky-700 dark:text-sky-300">
            {formatVolumeM3(r.consumptionM3)}
          </span>
          {r.isFlaggedHigh && <StatusBadge value="HIGH" label="High Spike" />}
        </div>
      ),
    },
    { key: 'source', label: 'Source', render: (r) => <StatusBadge value={r.source} /> },
    { key: 'recordedAt', label: 'Timestamp', render: (r) => formatDate(r.recordedAt, true) },
  ];

  return (
    <div>
      <PageHeader
        title="Meter Readings"
        description="Submit manual meter readings (m³ or Litres) or import bulk readings via CSV."
        breadcrumbs={[{ label: 'Meter Readings' }]}
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setCsvOpen(true)}>
              Import CSV
            </Button>
            <Button icon={Plus} onClick={() => setManualOpen(true)}>
              Record Reading
            </Button>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        filters={
          <>
            <select
              value={meterFilter}
              onChange={(e) => {
                setPage(1);
                setMeterFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Meters</option>
              {meters.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.meterCode} ({m.currentReadingM3} m³)
                </option>
              ))}
            </select>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setPage(1);
                setSourceFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Sources</option>
              <option value="MANUAL">Manual</option>
              <option value="CSV_IMPORT">CSV Import</option>
              <option value="SIMULATED">Simulated</option>
            </select>
          </>
        }
      />

      {/* Manual Reading Modal */}
      <Modal open={manualOpen} onClose={() => setManualOpen(false)} title="Record Meter Reading">
        <form onSubmit={handleSubmit(onSubmitReading)} className="space-y-4">
          <SelectField
            label="Water Meter"
            placeholder="Select meter"
            options={meters.map((m) => ({
              value: m._id,
              label: `${m.meterCode} — Current: ${m.currentReadingM3} m³`,
            }))}
            error={errors.meterId?.message}
            {...register('meterId')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Reading Value"
              type="number"
              step="0.01"
              error={errors.readingValue?.message}
              {...register('readingValue')}
            />
            <SelectField
              label="Unit"
              options={[
                { value: 'M3', label: 'Cubic Metres (m³)' },
                { value: 'LITRES', label: 'Litres (L)' },
              ]}
              {...register('unit')}
            />
          </div>
          <InputField
            label="Reading Timestamp (optional, defaults to now)"
            type="datetime-local"
            {...register('recordedAt')}
          />
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input type="checkbox" className="rounded" {...register('isCorrection')} />
            Authorized Reading Correction (allows lower/backdated value)
          </label>
          {isCorrection && (
            <InputField
              label="Correction Reason"
              placeholder="Explain why this reading overrides chronological history"
              {...register('correctionReason')}
            />
          )}
          <InputField label="Notes (Optional)" {...register('notes')} />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Submit Reading
            </Button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Bulk CSV Meter Reading Import"
        subtitle="Upload CSV with columns: meterCode, readingValue, unit (M3 or LITRES), recordedAt, notes."
      >
        <form onSubmit={onUploadCsv} className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
            <span>Need the exact column format?</span>
            <Button type="button" size="sm" variant="secondary" icon={Download} onClick={downloadSampleCsv}>
              Download Template
            </Button>
          </div>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
            className="block w-full rounded-lg border border-slate-300 p-2 text-xs dark:border-slate-700"
          />

          {csvResult && (
            <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
              <p className="font-semibold">
                Imported: {csvResult.imported} | Failed: {csvResult.failed}
              </p>
              {csvResult.errors?.length > 0 && (
                <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-rose-600 dark:text-rose-400">
                  {csvResult.errors.map((e, idx) => (
                    <li key={idx}>
                      Row {e.row} ({e.meterCode || 'N/A'}): {e.error}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCsvOpen(false)}>
              Close
            </Button>
            <Button type="submit" loading={csvUploading} icon={Upload}>
              Upload & Import
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

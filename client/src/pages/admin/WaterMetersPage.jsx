import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, Plus, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { InputField, SelectField } from '../../components/common/FormFields';
import { Drawer, Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { METER_TYPES } from '../../utils/constants';
import { formatDate, formatVolumeM3 } from '../../utils/formatters';

const meterSchema = z.object({
  meterCode: z.string().min(2, 'Meter ID/code is required'),
  serialNumber: z.string().min(2, 'Serial number is required'),
  meterType: z.enum(METER_TYPES.map((m) => m.value)),
  buildingId: z.string().optional(),
  householdId: z.string().optional(),
  locationDescription: z.string().optional(),
  initialReading: z.coerce.number().min(0),
  unit: z.enum(['M3', 'LITRES']).default('M3'),
});

const replaceSchema = z.object({
  newSerialNumber: z.string().min(2, 'New serial number is required'),
  finalOldReadingM3: z.coerce.number().min(0),
  initialNewReadingM3: z.coerce.number().min(0),
  reason: z.string().min(3, 'Replacement reason is required'),
});

export const WaterMetersPage = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [households, setHouseholds] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [replaceTarget, setReplaceTarget] = useState(null);

  const createForm = useForm({
    resolver: zodResolver(meterSchema),
    defaultValues: { meterType: 'HOUSEHOLD', unit: 'M3', initialReading: 0 },
  });

  const replaceForm = useForm({
    resolver: zodResolver(replaceSchema),
    defaultValues: { initialNewReadingM3: 0 },
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/meters', {
        params: { page, limit: 15, search: search || undefined, meterType: typeFilter || undefined },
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
  }, [page, search, typeFilter]);

  useEffect(() => {
    Promise.all([api.get('/buildings?limit=100'), api.get('/households?limit=200')])
      .then(([bRes, hRes]) => {
        setBuildings(bRes.data.data || []);
        setHouseholds(hRes.data.data || []);
      })
      .catch(() => {});
  }, []);

  const onCreate = async (values) => {
    try {
      await api.post('/meters', {
        ...values,
        meterCode: values.meterCode.toUpperCase(),
        buildingId: values.buildingId || null,
        householdId: values.householdId || null,
      });
      toast.success('Water meter registered');
      setCreateOpen(false);
      createForm.reset();
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openDetails = async (meter) => {
    try {
      const res = await api.get(`/meters/${meter._id}`);
      setDetailData(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const toggleDeactivate = async (meter) => {
    const nextStatus = meter.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.put(`/meters/${meter._id}`, { status: nextStatus });
      toast.success(`Meter set to ${nextStatus.toLowerCase()}`);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onReplace = async (values) => {
    try {
      await api.post(`/meters/${replaceTarget._id}/replace`, values);
      toast.success('Meter replacement recorded');
      setReplaceTarget(null);
      replaceForm.reset();
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'meterCode',
      label: 'Meter ID / Serial',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{r.meterCode}</p>
          <p className="text-xs text-slate-500">SN: {r.serialNumber}</p>
        </div>
      ),
    },
    { key: 'meterType', label: 'Type', render: (r) => <StatusBadge value={r.meterType} /> },
    {
      key: 'assignment',
      label: 'Assignment',
      render: (r) =>
        r.householdId
          ? `${r.buildingId?.name || ''} • Unit ${r.householdId.householdNumber}`
          : r.buildingId?.name || 'Organization Level',
    },
    {
      key: 'currentReadingM3',
      label: 'Current Reading',
      render: (r) => <strong>{formatVolumeM3(r.currentReadingM3)}</strong>,
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" icon={Eye} onClick={() => openDetails(r)}>
            History
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={RefreshCw}
            onClick={() => {
              setReplaceTarget(r);
              replaceForm.reset({
                newSerialNumber: '',
                finalOldReadingM3: r.currentReadingM3,
                initialNewReadingM3: 0,
                reason: '',
              });
            }}
          >
            Replace
          </Button>
          <Button size="sm" variant="ghost" onClick={() => toggleDeactivate(r)}>
            {r.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Water Meters"
        description="Register household, building, common-area, and industrial meters with replacement audit trails."
        breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Water Meters' }]}
        actions={
          <Button icon={Plus} onClick={() => setCreateOpen(true)}>
            Add Water Meter
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        searchValue={search}
        onSearchChange={(v) => {
          setPage(1);
          setSearch(v);
        }}
        searchPlaceholder="Search meter ID, serial number, or location..."
        filters={
          <select
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">All Meter Types</option>
            {METER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        }
      />

      {/* Register Meter Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register Water Meter" size="lg">
        <form onSubmit={createForm.handleSubmit(onCreate)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField label="Meter ID / Code" placeholder="MTR-A101" error={createForm.formState.errors.meterCode?.message} {...createForm.register('meterCode')} />
            <InputField label="Serial Number" placeholder="SN-900101" error={createForm.formState.errors.serialNumber?.message} {...createForm.register('serialNumber')} />
            <SelectField label="Meter Type" options={METER_TYPES} {...createForm.register('meterType')} />
            <SelectField
              label="Building (Optional)"
              placeholder="Select building"
              options={buildings.map((b) => ({ value: b._id, label: b.name }))}
              {...createForm.register('buildingId')}
            />
            <SelectField
              label="Household (For Household Meters)"
              placeholder="None / Building-level"
              options={households.map((h) => ({
                value: h._id,
                label: `${h.buildingId?.code || ''} - ${h.householdNumber}`,
              }))}
              {...createForm.register('householdId')}
            />
            <InputField label="Location Description" placeholder="Shaft B, 1st Floor" {...createForm.register('locationDescription')} />
            <InputField label="Initial Reading" type="number" step="0.01" {...createForm.register('initialReading')} />
            <SelectField
              label="Initial Unit"
              options={[
                { value: 'M3', label: 'Cubic Metres (m³)' },
                { value: 'LITRES', label: 'Litres (L)' },
              ]}
              {...createForm.register('unit')}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createForm.formState.isSubmitting}>
              Register Meter
            </Button>
          </div>
        </form>
      </Modal>

      {/* Replace Meter Modal */}
      <Modal
        open={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title={`Replace Meter ${replaceTarget?.meterCode || ''}`}
        subtitle="Logs old meter final reading and resets baseline for the new physical unit."
      >
        <form onSubmit={replaceForm.handleSubmit(onReplace)} className="space-y-4">
          <InputField
            label="New Serial Number"
            error={replaceForm.formState.errors.newSerialNumber?.message}
            {...replaceForm.register('newSerialNumber')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Final Reading of Old Meter (m³)"
              type="number"
              step="0.01"
              error={replaceForm.formState.errors.finalOldReadingM3?.message}
              {...replaceForm.register('finalOldReadingM3')}
            />
            <InputField
              label="Initial Reading of New Meter (m³)"
              type="number"
              step="0.01"
              error={replaceForm.formState.errors.initialNewReadingM3?.message}
              {...replaceForm.register('initialNewReadingM3')}
            />
          </div>
          <InputField
            label="Replacement Reason"
            placeholder="Faulty mechanical dial / Scheduled calibration"
            error={replaceForm.formState.errors.reason?.message}
            {...replaceForm.register('reason')}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReplaceTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={replaceForm.formState.isSubmitting}>
              Record Replacement
            </Button>
          </div>
        </form>
      </Modal>

      {/* Meter Details & History Drawer */}
      <Drawer
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={`Meter ${detailData?.meter?.meterCode || ''}`}
        subtitle={`Serial: ${detailData?.meter?.serialNumber || ''}`}
      >
        {detailData && (
          <div className="space-y-6 text-xs">
            <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-800/50">
              <p>
                <strong>Current Reading:</strong> {formatVolumeM3(detailData.meter.currentReadingM3)}
              </p>
              <p className="mt-1">
                <strong>Last Read:</strong> {formatDate(detailData.meter.lastReadingAt, true)}
              </p>
              <p className="mt-1">
                <strong>Location:</strong> {detailData.meter.locationDescription || 'Not specified'}
              </p>
            </div>

            <div>
              <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                Recent Readings
              </h4>
              {!detailData.readings?.length ? (
                <p className="text-slate-400">No readings recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {detailData.readings.map((r) => (
                    <div key={r._id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {r.readingValueM3} m³ (+{r.consumptionM3} m³)
                        </p>
                        <p className="text-slate-400">{formatDate(r.recordedAt, true)}</p>
                      </div>
                      <StatusBadge value={r.source} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                Replacement History
              </h4>
              {!detailData.meter.replacementHistory?.length ? (
                <p className="text-slate-400">Original meter still installed.</p>
              ) : (
                <div className="space-y-2">
                  {detailData.meter.replacementHistory.map((rep) => (
                    <div
                      key={rep._id}
                      className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700"
                    >
                      <p className="font-semibold">
                        {rep.oldSerialNumber} → {rep.newSerialNumber}
                      </p>
                      <p className="text-slate-500">{rep.reason}</p>
                      <p className="text-slate-400">{formatDate(rep.replacedAt, true)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};

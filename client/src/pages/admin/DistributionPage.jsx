import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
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
import { formatDate, formatLitres } from '../../utils/formatters';

const schema = z.object({
  sourceTankId: z.string().min(1, 'Source tank is required'),
  destinationBuildingId: z.string().optional(),
  destinationHouseholdId: z.string().optional(),
  allocatedLitres: z.coerce.number().min(1, 'Allocation must be at least 1 L'),
  distributionDate: z.string().min(1, 'Date is required'),
  responsibleStaffId: z.string().optional(),
  notes: z.string().optional(),
});

export const DistributionPage = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [tanks, setTanks] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [households, setHouseholds] = useState([]);
  const [staff, setStaff] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const [actionTarget, setActionTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [distributedLitres, setDistributedLitres] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/distributions', {
        params: { page, limit: 15, status: statusFilter || undefined },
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
  }, [page, statusFilter]);

  useEffect(() => {
    Promise.all([
      api.get('/tanks?limit=100'),
      api.get('/buildings?limit=100'),
      api.get('/households?limit=200'),
      api.get('/users?limit=100'),
    ])
      .then(([tRes, bRes, hRes, uRes]) => {
        setTanks(tRes.data.data.tanks || []);
        setBuildings(bRes.data.data || []);
        setHouseholds(hRes.data.data || []);
        setStaff((uRes.data.data || []).filter((u) => u.role !== 'RESIDENT'));
      })
      .catch(() => {});
  }, []);

  const onCreate = async (values) => {
    try {
      await api.post('/distributions', {
        ...values,
        destinationBuildingId: values.destinationBuildingId || null,
        destinationHouseholdId: values.destinationHouseholdId || null,
        responsibleStaffId: values.responsibleStaffId || null,
        distributionDate: new Date(values.distributionDate).toISOString(),
      });
      toast.success('Distribution schedule created');
      setCreateOpen(false);
      reset();
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const applyTransition = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/distributions/${actionTarget._id}/status`, {
        status: nextStatus,
        ...(nextStatus === 'COMPLETED' ? { distributedLitres: Number(distributedLitres) } : {}),
        ...(nextStatus === 'CANCELLED' ? { cancellationReason } : {}),
      });
      toast.success(`Distribution moved to ${nextStatus}`);
      setActionTarget(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const quickTransition = async (dist, status) => {
    if (status === 'COMPLETED' || status === 'CANCELLED') {
      setActionTarget(dist);
      setNextStatus(status);
      setDistributedLitres(String(dist.allocatedLitres));
      setCancellationReason('');
      return;
    }
    try {
      await api.put(`/distributions/${dist._id}/status`, { status });
      toast.success(`Distribution moved to ${status}`);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'distributionCode',
      label: 'Schedule',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
            {r.distributionCode}
          </p>
          <p className="text-xs text-slate-500">{formatDate(r.distributionDate, true)}</p>
        </div>
      ),
    },
    {
      key: 'source',
      label: 'Source Tank',
      render: (r) => r.sourceTankId?.name || '—',
    },
    {
      key: 'destination',
      label: 'Destination',
      render: (r) =>
        r.destinationHouseholdId
          ? `Unit ${r.destinationHouseholdId.householdNumber}`
          : r.destinationBuildingId?.name || '—',
    },
    {
      key: 'qty',
      label: 'Allocated / Distributed',
      render: (r) => `${formatLitres(r.allocatedLitres)} / ${formatLitres(r.distributedLitres)}`,
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'actions',
      label: 'Workflow',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {r.status === 'PLANNED' && (
            <Button size="sm" variant="secondary" onClick={() => quickTransition(r, 'APPROVED')}>
              Approve
            </Button>
          )}
          {r.status === 'APPROVED' && (
            <Button size="sm" variant="secondary" onClick={() => quickTransition(r, 'IN_PROGRESS')}>
              Start
            </Button>
          )}
          {r.status === 'IN_PROGRESS' && (
            <Button size="sm" onClick={() => quickTransition(r, 'COMPLETED')}>
              Complete
            </Button>
          )}
          {['PLANNED', 'APPROVED', 'IN_PROGRESS'].includes(r.status) && (
            <Button size="sm" variant="ghost" onClick={() => quickTransition(r, 'CANCELLED')}>
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Water Distribution Management"
        description="Schedule allocations from reservoirs without exceeding available water."
        breadcrumbs={[{ label: 'Water Distribution' }]}
        actions={
          <Button icon={Plus} onClick={() => setCreateOpen(true)}>
            Create Schedule
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">All Statuses</option>
            <option value="PLANNED">Planned</option>
            <option value="APPROVED">Approved</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        }
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Distribution Schedule">
        <form onSubmit={handleSubmit(onCreate)} className="space-y-4">
          <SelectField
            label="Source Tank"
            placeholder="Select source tank"
            options={tanks.map((t) => ({
              value: t._id,
              label: `${t.name} (Available: ${formatLitres(t.currentQuantityLitres)})`,
            }))}
            error={errors.sourceTankId?.message}
            {...register('sourceTankId')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Destination Building"
              placeholder="Select building"
              options={buildings.map((b) => ({ value: b._id, label: b.name }))}
              {...register('destinationBuildingId')}
            />
            <SelectField
              label="Destination Household (Optional)"
              placeholder="Building-wide"
              options={households.map((h) => ({ value: h._id, label: h.householdNumber }))}
              {...register('destinationHouseholdId')}
            />
            <InputField
              label="Allocated Quantity (Litres)"
              type="number"
              min="1"
              error={errors.allocatedLitres?.message}
              {...register('allocatedLitres')}
            />
            <InputField
              label="Distribution Date & Time"
              type="datetime-local"
              error={errors.distributionDate?.message}
              {...register('distributionDate')}
            />
          </div>
          <SelectField
            label="Responsible Staff"
            placeholder="Self / Current User"
            options={staff.map((s) => ({ value: s._id, label: `${s.name} (${s.role})` }))}
            {...register('responsibleStaffId')}
          />
          <InputField label="Notes" {...register('notes')} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Create Schedule
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={
          nextStatus === 'COMPLETED'
            ? `Complete Distribution ${actionTarget?.distributionCode || ''}`
            : `Cancel Distribution ${actionTarget?.distributionCode || ''}`
        }
      >
        <form onSubmit={applyTransition} className="space-y-4">
          {nextStatus === 'COMPLETED' ? (
            <InputField
              label="Actual Distributed Quantity (Litres)"
              type="number"
              min="1"
              max={actionTarget?.allocatedLitres}
              value={distributedLitres}
              onChange={(e) => setDistributedLitres(e.target.value)}
              required
            />
          ) : (
            <InputField
              label="Cancellation Reason"
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              required
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setActionTarget(null)}>
              Back
            </Button>
            <Button type="submit" variant={nextStatus === 'CANCELLED' ? 'danger' : 'primary'}>
              Confirm
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

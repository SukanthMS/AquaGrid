import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { InputField, SelectField, TextareaField } from '../../components/common/FormFields';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { ROLES } from '../../utils/constants';
import { formatDate, formatLitres } from '../../utils/formatters';

const createSchema = z.object({
  requiredLitres: z.coerce.number().min(500, 'Minimum 500 Litres'),
  reason: z.string().min(3, 'Reason is required'),
  requestedDate: z.string().min(1, 'Preferred date is required'),
  deliveryAddress: z.string().min(3, 'Delivery address is required'),
  lat: z.string().optional(),
  lng: z.string().optional(),
});

export const TankerRequestsPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [manageTarget, setManageTarget] = useState(null);
  const [mStatus, setMStatus] = useState('APPROVED');
  const [mRejection, setMRejection] = useState('');
  const [mVendor, setMVendor] = useState('');
  const [mVehicle, setMVehicle] = useState('');
  const [mDriver, setMDriver] = useState('');
  const [mDelivered, setMDelivered] = useState('');

  const isManager = [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER].includes(user?.role);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createSchema),
    defaultValues: { requiredLitres: 5000 },
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/tankers', {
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

  const onCreate = async (values) => {
    try {
      await api.post('/tankers', {
        requiredLitres: values.requiredLitres,
        reason: values.reason,
        requestedDate: new Date(values.requestedDate).toISOString(),
        deliveryAddress: values.deliveryAddress,
        location: {
          lat: values.lat ? Number(values.lat) : null,
          lng: values.lng ? Number(values.lng) : null,
        },
      });
      toast.success('Water tanker request submitted');
      setCreateOpen(false);
      reset();
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openManage = (reqItem) => {
    setManageTarget(reqItem);
    setMStatus(reqItem.status === 'PENDING' ? 'APPROVED' : reqItem.status);
    setMRejection(reqItem.rejectionReason || '');
    setMVendor(reqItem.tankerDetails?.vendorName || '');
    setMVehicle(reqItem.tankerDetails?.vehicleNumber || '');
    setMDriver(reqItem.tankerDetails?.driverName || '');
    setMDelivered(String(reqItem.deliveredLitres || reqItem.requiredLitres));
  };

  const onManageSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/tankers/${manageTarget._id}`, {
        status: mStatus,
        rejectionReason: mRejection,
        deliveredLitres: mStatus === 'DELIVERED' ? Number(mDelivered) : undefined,
        tankerDetails: {
          vendorName: mVendor,
          vehicleNumber: mVehicle,
          driverName: mDriver,
        },
      });
      toast.success('Tanker request updated');
      setManageTarget(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'requestCode',
      label: 'Request',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{r.requestCode}</p>
          <p className="text-xs text-slate-500">{formatDate(r.requestedDate)}</p>
        </div>
      ),
    },
    {
      key: 'requester',
      label: 'Requested By',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-900 dark:text-white">{r.requestedByUserId?.name || '—'}</p>
          <p className="text-slate-500">{r.householdId?.householdNumber || r.deliveryAddress}</p>
        </div>
      ),
    },
    {
      key: 'requiredLitres',
      label: 'Quantity',
      render: (r) => (
        <span>
          <strong>{formatLitres(r.requiredLitres)}</strong>
          {r.deliveredLitres > 0 && ` (Deliv: ${formatLitres(r.deliveredLitres)})`}
        </span>
      ),
    },
    { key: 'reason', label: 'Reason' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    ...(isManager
      ? [
          {
            key: 'actions',
            label: 'Manage',
            render: (r) => (
              <Button size="sm" variant="secondary" icon={Truck} onClick={() => openManage(r)}>
                Update
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div>
      <PageHeader
        title="Water Tanker Management"
        description="Request emergency or supplementary water tankers and track delivery dispatch."
        breadcrumbs={[{ label: 'Tanker Requests' }]}
        actions={
          <Button icon={Plus} onClick={() => setCreateOpen(true)}>
            Request Water Tanker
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
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="DELIVERED">Delivered</option>
            <option value="REJECTED">Rejected</option>
          </select>
        }
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Request Water Tanker">
        <form onSubmit={handleSubmit(onCreate)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Required Quantity (Litres)"
              type="number"
              min="500"
              step="500"
              error={errors.requiredLitres?.message}
              {...register('requiredLitres')}
            />
            <InputField
              label="Requested Delivery Date"
              type="date"
              error={errors.requestedDate?.message}
              {...register('requestedDate')}
            />
          </div>
          <InputField
            label="Delivery Address / Gate"
            placeholder="Block A Sump / Gate 2"
            error={errors.deliveryAddress?.message}
            {...register('deliveryAddress')}
          />
          <TextareaField
            label="Reason"
            placeholder="Overhead supply interruption / Event requirement"
            error={errors.reason?.message}
            {...register('reason')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField label="Latitude (optional)" type="number" step="any" {...register('lat')} />
            <InputField label="Longitude (optional)" type="number" step="any" {...register('lng')} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(manageTarget)}
        onClose={() => setManageTarget(null)}
        title={`Manage Tanker ${manageTarget?.requestCode || ''}`}
      >
        <form onSubmit={onManageSubmit} className="space-y-4">
          <SelectField
            label="Status"
            value={mStatus}
            onChange={(e) => setMStatus(e.target.value)}
            options={[
              { value: 'APPROVED', label: 'Approved' },
              { value: 'SCHEDULED', label: 'Scheduled' },
              { value: 'IN_TRANSIT', label: 'In Transit' },
              { value: 'DELIVERED', label: 'Delivered' },
              { value: 'REJECTED', label: 'Rejected' },
            ]}
          />
          {mStatus === 'REJECTED' ? (
            <TextareaField
              label="Rejection Reason"
              value={mRejection}
              onChange={(e) => setMRejection(e.target.value)}
              required
            />
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <InputField label="Tanker Vendor" value={mVendor} onChange={(e) => setMVendor(e.target.value)} />
                <InputField label="Vehicle Number" value={mVehicle} onChange={(e) => setMVehicle(e.target.value)} />
              </div>
              <InputField label="Driver Name" value={mDriver} onChange={(e) => setMDriver(e.target.value)} />
              {mStatus === 'DELIVERED' && (
                <InputField
                  label="Delivered Quantity (Litres)"
                  type="number"
                  value={mDelivered}
                  onChange={(e) => setMDelivered(e.target.value)}
                  required
                />
              )}
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setManageTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Update Request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

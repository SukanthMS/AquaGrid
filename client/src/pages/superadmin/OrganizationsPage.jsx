import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, PauseCircle, PlayCircle, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { InputField, SelectField } from '../../components/common/FormFields';
import { ConfirmationModal, Modal } from '../../components/common/Modal';
import { FormSection } from '../../components/common/FormSection';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { ORGANIZATION_TYPES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

const orgSchema = z.object({
  name: z.string().min(2, 'Organization name is required'),
  code: z.string().min(2, 'Code is required').max(24),
  type: z.enum(ORGANIZATION_TYPES.map((t) => t.value)),
  address: z.string().min(3, 'Address is required'),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  postalCode: z.string().min(3, 'Postal code is required'),
  contactEmail: z.string().email('Valid email required'),
  contactNumber: z.string().min(5, 'Contact number required'),
  adminName: z.string().min(2, 'Admin name is required'),
  adminEmail: z.string().email('Valid admin email required'),
  adminPassword: z
    .string()
    .min(8, 'Min 8 characters')
    .regex(/[A-Z]/, 'Include uppercase')
    .regex(/[a-z]/, 'Include lowercase')
    .regex(/[0-9]/, 'Include number'),
});

export const OrganizationsPage = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [openModal, setOpenModal] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(orgSchema),
    defaultValues: { type: 'GATED_COMMUNITY' },
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/organizations', {
        params: { page, limit: 15, search: search || undefined, status: statusFilter || undefined },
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
  }, [page, search, statusFilter]);

  const onCreate = async (values) => {
    try {
      await api.post('/organizations', {
        name: values.name,
        code: values.code.toUpperCase(),
        type: values.type,
        address: values.address,
        city: values.city,
        state: values.state,
        postalCode: values.postalCode,
        contactEmail: values.contactEmail,
        contactNumber: values.contactNumber,
        adminUser: {
          name: values.adminName,
          email: values.adminEmail,
          password: values.adminPassword,
        },
      });
      toast.success('Organization and administrator created');
      setOpenModal(false);
      reset();
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const toggleStatus = async () => {
    if (!confirmTarget) return;
    const nextStatus = confirmTarget.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setConfirmLoading(true);
    try {
      await api.put(`/organizations/${confirmTarget._id}`, { status: nextStatus });
      toast.success(`Organization ${nextStatus.toLowerCase()}`);
      setConfirmTarget(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setConfirmLoading(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Organization',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{r.name}</p>
          <p className="text-xs text-slate-500">
            Code: {r.code} • {r.city}, {r.state}
          </p>
        </div>
      ),
    },
    { key: 'type', label: 'Type', render: (r) => <StatusBadge value={r.type} /> },
    {
      key: 'admin',
      label: 'Administrator',
      render: (r) =>
        r.adminUserId ? (
          <div className="text-xs">
            <p className="font-medium text-slate-800 dark:text-slate-200">{r.adminUserId.name}</p>
            <p className="text-slate-500">{r.adminUserId.email}</p>
          </div>
        ) : (
          'Unassigned'
        ),
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'registrationDate', label: 'Registered', render: (r) => formatDate(r.registrationDate) },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <Button
          size="sm"
          variant="secondary"
          icon={r.status === 'ACTIVE' ? PauseCircle : PlayCircle}
          onClick={() => setConfirmTarget(r)}
        >
          {r.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Organizations"
        description="Register, activate, and monitor tenant organizations on AquaGrid."
        breadcrumbs={[{ label: 'Super Admin', to: '/super-admin' }, { label: 'Organizations' }]}
        actions={
          <Button icon={Plus} onClick={() => setOpenModal(true)}>
            Register Organization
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
        onSearchChange={(val) => {
          setPage(1);
          setSearch(val);
        }}
        searchPlaceholder="Search organization name, code, or city..."
        activeFilterCount={statusFilter ? 1 : 0}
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
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        }
      />

      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Register New Organization"
        subtitle="Creates an isolated tenant workspace and initial Organization Admin account."
        size="lg"
      >
        <form onSubmit={handleSubmit(onCreate)} className="space-y-4">
          <FormSection title="Organization Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label="Organization Name" error={errors.name?.message} {...register('name')} />
              <InputField label="Organization Code" placeholder="GVRC" error={errors.code?.message} {...register('code')} />
              <SelectField label="Type" options={ORGANIZATION_TYPES} error={errors.type?.message} {...register('type')} />
              <InputField label="Contact Email" type="email" error={errors.contactEmail?.message} {...register('contactEmail')} />
              <InputField label="Contact Number" error={errors.contactNumber?.message} {...register('contactNumber')} />
              <InputField label="Address" error={errors.address?.message} {...register('address')} />
              <InputField label="City" error={errors.city?.message} {...register('city')} />
              <InputField label="State" error={errors.state?.message} {...register('state')} />
              <InputField label="Postal Code" error={errors.postalCode?.message} {...register('postalCode')} />
            </div>
          </FormSection>

          <FormSection title="Primary Organization Admin">
            <div className="grid gap-4 sm:grid-cols-3">
              <InputField label="Admin Name" error={errors.adminName?.message} {...register('adminName')} />
              <InputField label="Admin Email" type="email" error={errors.adminEmail?.message} {...register('adminEmail')} />
              <InputField label="Initial Password" type="password" error={errors.adminPassword?.message} {...register('adminPassword')} />
            </div>
          </FormSection>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Create Organization
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmationModal
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={toggleStatus}
        loading={confirmLoading}
        variant={confirmTarget?.status === 'ACTIVE' ? 'danger' : 'primary'}
        title={confirmTarget?.status === 'ACTIVE' ? 'Suspend Organization' : 'Activate Organization'}
        message={
          confirmTarget?.status === 'ACTIVE'
            ? `Suspend "${confirmTarget?.name}"? Users in this organization will temporarily lose access.`
            : `Restore access for "${confirmTarget?.name}"?`
        }
        confirmText={confirmTarget?.status === 'ACTIVE' ? 'Suspend Organization' : 'Activate Organization'}
      />
    </div>
  );
};

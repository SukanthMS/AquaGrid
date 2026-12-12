import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, UserCheck, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { InputField, SelectField } from '../../components/common/FormFields';
import { ConfirmationModal, Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { ROLE_LABELS, ROLES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

const userSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email required'),
  phone: z.string().optional(),
  role: z.string().min(2),
  organizationId: z.string().optional(),
  password: z
    .string()
    .min(8, 'Min 8 characters')
    .regex(/[A-Z]/, 'Include uppercase')
    .regex(/[a-z]/, 'Include lowercase')
    .regex(/[0-9]/, 'Include number'),
});

export const UsersManagementPage = ({ staffMode = false }) => {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [openModal, setOpenModal] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const isSuperAdmin = currentUser?.role === ROLES.SUPER_ADMIN;

  const availableRoles = isSuperAdmin
    ? Object.values(ROLES)
    : [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER, ROLES.MAINTENANCE_STAFF, ROLES.RESIDENT];

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(userSchema),
    defaultValues: {
      role: staffMode ? ROLES.WATER_MANAGER : ROLES.RESIDENT,
    },
  });

  const selectedRole = watch('role');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/users', {
        params: { page, limit: 15, search: search || undefined, role: roleFilter || undefined },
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
  }, [page, search, roleFilter]);

  useEffect(() => {
    if (isSuperAdmin) {
      api
        .get('/organizations?limit=100')
        .then((res) => setOrgs(res.data.data || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const onCreate = async (values) => {
    try {
      await api.post('/users', {
        ...values,
        organizationId:
          values.role === ROLES.SUPER_ADMIN
            ? null
            : isSuperAdmin
            ? values.organizationId
            : currentUser.organizationId?._id || currentUser.organizationId,
      });
      toast.success('User account created');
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
      await api.put(`/users/${confirmTarget._id}`, { status: nextStatus });
      toast.success(`User ${nextStatus.toLowerCase()}`);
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
      label: 'User',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{r.name}</p>
          <p className="text-xs text-slate-500">{r.email}</p>
        </div>
      ),
    },
    { key: 'role', label: 'Role', render: (r) => <StatusBadge value={r.role} label={ROLE_LABELS[r.role]} /> },
    ...(isSuperAdmin
      ? [
          {
            key: 'org',
            label: 'Organization',
            render: (r) => r.organizationId?.name || 'Platform Global',
          },
        ]
      : []),
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'lastLoginAt', label: 'Last Login', render: (r) => formatDate(r.lastLoginAt, true) },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) =>
        r._id !== currentUser?._id ? (
          <Button
            size="sm"
            variant="secondary"
            icon={r.status === 'ACTIVE' ? UserX : UserCheck}
            onClick={() => setConfirmTarget(r)}
          >
            {r.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
          </Button>
        ) : (
          <span className="text-xs text-slate-400">Current User</span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={staffMode ? 'Staff & Member Accounts' : 'User Management'}
        description={
          staffMode
            ? 'Create and manage Water Managers, Maintenance Staff, and Residents in your organization.'
            : 'Manage user accounts, roles, and access across the platform.'
        }
        breadcrumbs={[{ label: staffMode ? 'Staff Management' : 'User Management' }]}
        actions={
          <Button icon={Plus} onClick={() => setOpenModal(true)}>
            Add Account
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
        searchPlaceholder="Search by name, email, or phone..."
        activeFilterCount={roleFilter ? 1 : 0}
        filters={
          <select
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">All Roles</option>
            {availableRoles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        }
      />

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Create User Account">
        <form onSubmit={handleSubmit(onCreate)} className="space-y-4">
          <InputField label="Full Name" error={errors.name?.message} {...register('name')} />
          <InputField label="Email" type="email" error={errors.email?.message} {...register('email')} />
          <InputField label="Phone" error={errors.phone?.message} {...register('phone')} />
          <SelectField
            label="Role"
            options={availableRoles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
            error={errors.role?.message}
            {...register('role')}
          />
          {isSuperAdmin && selectedRole !== ROLES.SUPER_ADMIN && (
            <SelectField
              label="Organization"
              placeholder="Select Organization"
              options={orgs.map((o) => ({ value: o._id, label: `${o.name} (${o.code})` }))}
              error={errors.organizationId?.message}
              {...register('organizationId')}
            />
          )}
          <InputField
            label="Initial Password"
            type="password"
            hint="Min 8 characters with uppercase, lowercase, and a number."
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Create User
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
        title={confirmTarget?.status === 'ACTIVE' ? 'Suspend Account' : 'Activate Account'}
        message={
          confirmTarget?.status === 'ACTIVE'
            ? `Suspend account for ${confirmTarget?.name} (${confirmTarget?.email})? They will be unable to sign in.`
            : `Activate account for ${confirmTarget?.name} (${confirmTarget?.email})?`
        }
        confirmText={confirmTarget?.status === 'ACTIVE' ? 'Suspend Account' : 'Activate Account'}
      />
    </div>
  );
};

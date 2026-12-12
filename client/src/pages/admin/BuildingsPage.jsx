import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Edit2, Plus } from 'lucide-react';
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

const schema = z.object({
  name: z.string().min(1, 'Building name is required'),
  code: z.string().min(1, 'Code is required').max(24),
  totalFloors: z.coerce.number().int().min(1).max(200),
  address: z.string().optional(),
  lat: z.string().optional(),
  lng: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const BuildingsPage = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { totalFloors: 5, status: 'ACTIVE' } });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/buildings', {
        params: { page, limit: 15, search: search || undefined },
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
  }, [page, search]);

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', code: '', totalFloors: 5, address: '', lat: '', lng: '', status: 'ACTIVE' });
    setModalOpen(true);
  };

  const openEdit = (b) => {
    setEditing(b);
    reset({
      name: b.name,
      code: b.code,
      totalFloors: b.totalFloors,
      address: b.address || '',
      lat: b.location?.lat ?? '',
      lng: b.location?.lng ?? '',
      status: b.status,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values) => {
    const payload = {
      name: values.name,
      code: values.code.toUpperCase(),
      totalFloors: values.totalFloors,
      address: values.address,
      status: values.status,
      location: {
        lat: values.lat === '' || values.lat === undefined ? null : Number(values.lat),
        lng: values.lng === '' || values.lng === undefined ? null : Number(values.lng),
      },
    };
    try {
      if (editing) {
        await api.put(`/buildings/${editing._id}`, payload);
        toast.success('Building updated');
      } else {
        await api.post('/buildings', payload);
        toast.success('Building created');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Building',
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">{r.name}</p>
            <p className="text-xs text-slate-500">Code: {r.code}</p>
          </div>
        </div>
      ),
    },
    { key: 'totalFloors', label: 'Floors' },
    { key: 'householdCount', label: 'Households' },
    { key: 'meterCount', label: 'Meters' },
    {
      key: 'location',
      label: 'Coordinates',
      render: (r) =>
        r.location?.lat != null && r.location?.lng != null
          ? `${r.location.lat.toFixed(4)}, ${r.location.lng.toFixed(4)}`
          : 'Not set',
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <Button size="sm" variant="secondary" icon={Edit2} onClick={() => openEdit(r)}>
          Edit
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Buildings"
        description="Manage buildings, floor structures, and map coordinates in your organization."
        breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Buildings' }]}
        actions={
          <Button icon={Plus} onClick={openCreate}>
            Add Building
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
        searchPlaceholder="Search building name or code..."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Building' : 'Create Building'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField label="Building Name" placeholder="Block A - Cedar" error={errors.name?.message} {...register('name')} />
            <InputField label="Building Code" placeholder="BLK-A" error={errors.code?.message} {...register('code')} />
            <InputField label="Total Floors" type="number" min="1" error={errors.totalFloors?.message} {...register('totalFloors')} />
            <SelectField
              label="Status"
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
              {...register('status')}
            />
          </div>
          <InputField label="Address / Wing Note" error={errors.address?.message} {...register('address')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField label="Latitude (optional)" type="number" step="any" placeholder="12.9716" {...register('lat')} />
            <InputField label="Longitude (optional)" type="number" step="any" placeholder="77.5946" {...register('lng')} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create Building'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

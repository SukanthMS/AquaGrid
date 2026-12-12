import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Edit2, History, Plus, UserCheck, UserMinus, UserPlus, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { InputField, SelectField, TextareaField } from '../../components/common/FormFields';
import { Drawer, Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate, formatVolumeM3 } from '../../utils/formatters';

const schema = z.object({
  buildingId: z.string().min(1, 'Select a building'),
  householdNumber: z.string().min(1, 'Unit/Household number is required'),
  floor: z.string().min(1, 'Floor is required'),
  residentUserId: z.string().optional(),
  occupantsCount: z.coerce.number().int().min(1).max(100),
  connectionType: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'COMMON', 'INDUSTRIAL']),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const HouseholdsPage = () => {
  const { toast } = useToast();
  const [tab, setTab] = useState('households');
  const [rows, setRows] = useState([]);
  const [availableHouseholds, setAvailableHouseholds] = useState([]);
  const [unassignedResidents, setUnassignedResidents] = useState([]);
  const [assignmentRequests, setAssignmentRequests] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [allResidents, setAllResidents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('');
  const [floorFilter, setFloorFilter] = useState('');
  const [assignmentFilter, setAssignmentFilter] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  // Assign / Reassign resident modal (from household row or from unassigned resident row)
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [targetHouseholdId, setTargetHouseholdId] = useState('');
  const [targetResidentId, setTargetResidentId] = useState('');
  const [allowReassign, setAllowReassign] = useState(false);
  const [assignReason, setAssignReason] = useState('');

  // Remove resident modal
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeReason, setRemoveReason] = useState('');

  // History drawer
  const [historyData, setHistoryData] = useState(null);

  // Review request modal
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState('APPROVED');
  const [reviewHouseholdId, setReviewHouseholdId] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { occupantsCount: 2, connectionType: 'RESIDENTIAL', status: 'ACTIVE' },
  });

  const loadHouseholds = async () => {
    setLoading(true);
    try {
      const res = await api.get('/households', {
        params: {
          page,
          limit: 15,
          search: search || undefined,
          buildingId: buildingFilter || undefined,
          floor: floorFilter || undefined,
          assignmentStatus: assignmentFilter || undefined,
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

  const loadSupporting = async () => {
    try {
      const [bRes, uRes, unRes, reqRes, availRes] = await Promise.all([
        api.get('/buildings?limit=100'),
        api.get('/users?role=RESIDENT&limit=200'),
        api.get('/households/unassigned-residents'),
        api.get('/households/assignment-requests'),
        api.get('/households?assignmentStatus=UNASSIGNED&status=ACTIVE&limit=100'),
      ]);
      setBuildings(bRes.data.data || []);
      setAllResidents(uRes.data.data || []);
      setUnassignedResidents(unRes.data.data || []);
      setAssignmentRequests(reqRes.data.data || []);
      setAvailableHouseholds(availRes.data.data || []);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadHouseholds();
  }, [page, search, buildingFilter, floorFilter, assignmentFilter]);

  useEffect(() => {
    loadSupporting();
  }, []);

  const refreshAll = async () => {
    await Promise.all([loadHouseholds(), loadSupporting()]);
  };

  const openCreate = () => {
    setEditing(null);
    reset({
      buildingId: buildings[0]?._id || '',
      householdNumber: '',
      floor: 'Floor 1',
      residentUserId: '',
      occupantsCount: 2,
      connectionType: 'RESIDENTIAL',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEdit = (h) => {
    setEditing(h);
    reset({
      buildingId: h.buildingId?._id || '',
      householdNumber: h.householdNumber,
      floor: h.floor,
      residentUserId: h.residentUserId?._id || '',
      occupantsCount: h.occupantsCount,
      connectionType: h.connectionType,
      status: h.status,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values) => {
    const payload = {
      ...values,
      residentUserId: values.residentUserId || null,
    };
    try {
      if (editing) {
        await api.put(`/households/${editing._id}`, payload);
        toast.success('Household updated');
      } else {
        await api.post('/households', payload);
        toast.success('Household created');
      }
      setModalOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openAssignFromHousehold = (h) => {
    setTargetHouseholdId(h._id);
    setTargetResidentId(h.residentUserId?._id || unassignedResidents[0]?._id || '');
    setAllowReassign(Boolean(h.residentUserId));
    setAssignReason('');
    setAssignModalOpen(true);
  };

  const openAssignFromResident = (resident) => {
    setTargetResidentId(resident._id);
    setTargetHouseholdId(availableHouseholds[0]?._id || '');
    setAllowReassign(false);
    setAssignReason('');
    setAssignModalOpen(true);
  };

  const onAssignSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/households/${targetHouseholdId}/assign-resident`, {
        residentUserId: targetResidentId,
        allowReassign,
        reason: assignReason,
      });
      toast.success('Resident assigned to household');
      setAssignModalOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onRemoveSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/households/${removeTarget._id}/remove-resident`, {
        reason: removeReason,
      });
      toast.success('Resident assignment removed');
      setRemoveTarget(null);
      setRemoveReason('');
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openHistory = async (h) => {
    try {
      const res = await api.get(`/households/${h._id}/assignment-history`);
      setHistoryData(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openReview = (reqItem, action) => {
    setReviewTarget(reqItem);
    setReviewAction(action);
    const matching = availableHouseholds.find(
      (h) =>
        h.householdNumber.toUpperCase() === reqItem.requestedHouseholdNumber.toUpperCase()
    );
    setReviewHouseholdId(matching?._id || availableHouseholds[0]?._id || '');
    setRejectionReason('');
  };

  const onReviewSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/households/assignment-requests/${reviewTarget._id}/review`, {
        status: reviewAction,
        householdId: reviewAction === 'APPROVED' ? reviewHouseholdId : null,
        rejectionReason: reviewAction === 'REJECTED' ? rejectionReason : '',
      });
      toast.success(`Request ${reviewAction.toLowerCase()}`);
      setReviewTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const pendingReqCount = assignmentRequests.filter((r) => r.status === 'PENDING').length;

  const householdColumns = [
    {
      key: 'householdNumber',
      label: 'Unit / Household',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{r.householdNumber}</p>
          <p className="text-xs text-slate-500">
            {r.buildingId?.name || '—'} • {r.floor}
          </p>
        </div>
      ),
    },
    {
      key: 'resident',
      label: 'Assigned Resident',
      render: (r) =>
        r.residentUserId ? (
          <div className="text-xs">
            <p className="font-medium text-slate-900 dark:text-white">{r.residentUserId.name}</p>
            <p className="text-slate-500">{r.residentUserId.email}</p>
          </div>
        ) : (
          <StatusBadge value="INACTIVE" label="Available / Unassigned" />
        ),
    },
    { key: 'occupantsCount', label: 'Occupants' },
    {
      key: 'meter',
      label: 'Linked Meter',
      render: (r) =>
        r.meter ? (
          <span className="font-mono text-xs font-medium text-sky-700 dark:text-sky-300">
            {r.meter.meterCode}
          </span>
        ) : (
          <span className="text-xs text-slate-400">No meter</span>
        ),
    },
    {
      key: 'totalConsumptionM3',
      label: 'Total Usage',
      render: (r) => formatVolumeM3(r.totalConsumptionM3 || 0),
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            icon={UserCheck}
            onClick={() => openAssignFromHousehold(r)}
          >
            {r.residentUserId ? 'Reassign' : 'Assign'}
          </Button>
          {r.residentUserId && (
            <Button
              size="sm"
              variant="ghost"
              icon={UserMinus}
              onClick={() => {
                setRemoveTarget(r);
                setRemoveReason('');
              }}
            >
              Remove
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={History} onClick={() => openHistory(r)}>
            History
          </Button>
          <Button size="sm" variant="ghost" icon={Edit2} onClick={() => openEdit(r)}>
            Edit
          </Button>
        </div>
      ),
    },
  ];

  const unassignedColumns = [
    {
      key: 'name',
      label: 'Resident',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{r.name}</p>
          <p className="text-xs text-slate-500">{r.email}</p>
        </div>
      ),
    },
    { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
    {
      key: 'assignmentStatus',
      label: 'Assignment State',
      render: (r) => <StatusBadge value={r.assignmentStatus === 'PENDING_APPROVAL' ? 'PENDING' : 'INACTIVE'} label={r.assignmentStatus || 'UNASSIGNED'} />,
    },
    { key: 'createdAt', label: 'Registered', render: (r) => formatDate(r.createdAt, true) },
    {
      key: 'actions',
      label: 'Action',
      render: (r) => (
        <Button
          size="sm"
          icon={UserPlus}
          disabled={!availableHouseholds.length}
          onClick={() => openAssignFromResident(r)}
        >
          Assign Household
        </Button>
      ),
    },
  ];

  const requestColumns = [
    {
      key: 'requestCode',
      label: 'Request',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{r.requestCode}</p>
          <p className="text-xs text-slate-500">{formatDate(r.createdAt, true)}</p>
        </div>
      ),
    },
    {
      key: 'resident',
      label: 'Resident',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-900 dark:text-white">{r.residentUserId?.name}</p>
          <p className="text-slate-500">{r.residentUserId?.email}</p>
        </div>
      ),
    },
    {
      key: 'requested',
      label: 'Requested Unit',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-900 dark:text-white">
            {r.requestedHouseholdNumber}
          </p>
          <p className="text-slate-500">
            {r.buildingId?.name || 'Any Building'} {r.requestedFloor ? `• ${r.requestedFloor}` : ''} •{' '}
            {r.occupantsCount} occupants
          </p>
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'actions',
      label: 'Review',
      render: (r) =>
        r.status === 'PENDING' ? (
          <div className="flex gap-1.5">
            <Button
              size="sm"
              icon={CheckCircle2}
              onClick={() => openReview(r, 'APPROVED')}
            >
              Approve & Assign
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={XCircle}
              onClick={() => openReview(r, 'REJECTED')}
            >
              Reject
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-500">
            {r.assignedHouseholdId ? `Assigned: ${r.assignedHouseholdId.householdNumber}` : r.rejectionReason}
          </span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Households & Resident Assignments"
        description="Search households by building, floor, or unit, assign unassigned residents, and review assignment requests."
        breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Households' }]}
        actions={
          <Button icon={Plus} onClick={openCreate}>
            Add Household
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {[
          { id: 'households', label: `Households (${meta?.total ?? rows.length})` },
          { id: 'unassigned', label: `Unassigned Residents (${unassignedResidents.length})` },
          { id: 'requests', label: `Assignment Requests (${pendingReqCount} Pending)` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.id
                ? 'bg-sky-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'households' && (
        <DataTable
          columns={householdColumns}
          data={rows}
          loading={loading}
          meta={meta}
          onPageChange={setPage}
          searchValue={search}
          onSearchChange={(v) => {
            setPage(1);
            setSearch(v);
          }}
          searchPlaceholder="Search building, floor, or household number..."
          filters={
            <>
              <select
                value={buildingFilter}
                onChange={(e) => {
                  setPage(1);
                  setBuildingFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Buildings</option>
                {buildings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={floorFilter}
                onChange={(e) => {
                  setPage(1);
                  setFloorFilter(e.target.value);
                }}
                placeholder="Filter floor (e.g. Floor 1)"
                className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={assignmentFilter}
                onChange={(e) => {
                  setPage(1);
                  setAssignmentFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Assignments</option>
                <option value="ASSIGNED">Assigned Only</option>
                <option value="UNASSIGNED">Available (Unassigned)</option>
              </select>
            </>
          }
        />
      )}

      {tab === 'unassigned' && (
        <DataTable
          columns={unassignedColumns}
          data={unassignedResidents}
          loading={loading}
          emptyTitle="No unassigned residents"
          emptyDescription="All active resident accounts are currently assigned to a household."
        />
      )}

      {tab === 'requests' && (
        <DataTable
          columns={requestColumns}
          data={assignmentRequests}
          loading={loading}
          emptyTitle="No assignment requests"
          emptyDescription="Requests submitted by newly registered residents will appear here."
        />
      )}

      {/* Create / Edit Household Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Household' : 'Add Household'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <SelectField
            label="Building"
            placeholder="Select building"
            disabled={Boolean(editing)}
            options={buildings.map((b) => ({ value: b._id, label: `${b.name} (${b.code})` }))}
            error={errors.buildingId?.message}
            {...register('buildingId')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField label="Household / Unit Number" placeholder="A-101" error={errors.householdNumber?.message} {...register('householdNumber')} />
            <InputField label="Floor" placeholder="Floor 1" error={errors.floor?.message} {...register('floor')} />
            <InputField label="Occupants Count" type="number" min="1" error={errors.occupantsCount?.message} {...register('occupantsCount')} />
            <SelectField
              label="Connection Type"
              options={[
                { value: 'RESIDENTIAL', label: 'Residential' },
                { value: 'COMMERCIAL', label: 'Commercial' },
                { value: 'COMMON', label: 'Common Area' },
                { value: 'INDUSTRIAL', label: 'Industrial' },
              ]}
              {...register('connectionType')}
            />
          </div>
          <SelectField
            label="Assign Resident (Optional)"
            placeholder="Unassigned"
            options={allResidents.map((r) => ({ value: r._id, label: `${r.name} (${r.email})` }))}
            {...register('residentUserId')}
          />
          <SelectField
            label="Status"
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
            ]}
            {...register('status')}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create Household'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign / Reassign Modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="Assign Resident to Household"
        subtitle="Links the resident account to the household unit, meter, consumption, and billing records."
      >
        <form onSubmit={onAssignSubmit} className="space-y-4">
          <SelectField
            label="Household"
            placeholder="Select household"
            value={targetHouseholdId}
            onChange={(e) => setTargetHouseholdId(e.target.value)}
            options={(rows.length ? rows : availableHouseholds).map((h) => ({
              value: h._id,
              label: `${h.buildingId?.name || ''} • ${h.householdNumber} (${h.floor})${
                h.residentUserId ? ` [Current: ${h.residentUserId.name}]` : ' [Available]'
              }`,
            }))}
            required
          />
          <SelectField
            label="Resident"
            placeholder="Select resident"
            value={targetResidentId}
            onChange={(e) => setTargetResidentId(e.target.value)}
            options={allResidents.map((r) => ({
              value: r._id,
              label: `${r.name} (${r.email})${r.householdId ? ' [Assigned]' : ' [Unassigned]'}`,
            }))}
            required
          />
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={allowReassign}
              onChange={(e) => setAllowReassign(e.target.checked)}
              className="rounded"
            />
            Allow reassignment (automatically moves resident or replaces previous occupant while preserving history)
          </label>
          <InputField
            label="Assignment Reason / Note"
            placeholder="New move-in / Approved resident verification"
            value={assignReason}
            onChange={(e) => setAssignReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Confirm Assignment</Button>
          </div>
        </form>
      </Modal>

      {/* Remove Assignment Modal */}
      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={`Remove Assignment: ${removeTarget?.householdNumber || ''}`}
      >
        <form onSubmit={onRemoveSubmit} className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            This will unassign <strong>{removeTarget?.residentUserId?.name}</strong> from household{' '}
            <strong>{removeTarget?.householdNumber}</strong> while preserving full historical logs.
          </p>
          <InputField
            label="Reason for Removal"
            placeholder="Tenant vacated / Corrected assignment"
            value={removeReason}
            onChange={(e) => setRemoveReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Remove Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Review Request Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`${reviewAction === 'APPROVED' ? 'Approve' : 'Reject'} Request ${reviewTarget?.requestCode || ''}`}
      >
        <form onSubmit={onReviewSubmit} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/50">
            <p>
              <strong>Resident:</strong> {reviewTarget?.residentUserId?.name} ({reviewTarget?.residentUserId?.email})
            </p>
            <p className="mt-1">
              <strong>Requested:</strong> {reviewTarget?.requestedHouseholdNumber}{' '}
              {reviewTarget?.buildingId?.name ? `(${reviewTarget.buildingId.name})` : ''}
            </p>
          </div>
          {reviewAction === 'APPROVED' ? (
            <SelectField
              label="Select Available Household to Assign"
              placeholder="Choose household"
              value={reviewHouseholdId}
              onChange={(e) => setReviewHouseholdId(e.target.value)}
              options={availableHouseholds.map((h) => ({
                value: h._id,
                label: `${h.buildingId?.name || ''} • ${h.householdNumber} (${h.floor})`,
              }))}
              required
            />
          ) : (
            <TextareaField
              label="Rejection Reason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              required
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant={reviewAction === 'REJECTED' ? 'danger' : 'primary'}>
              {reviewAction === 'APPROVED' ? 'Approve & Assign' : 'Confirm Rejection'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assignment History Drawer */}
      <Drawer
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={`Assignment History: ${historyData?.householdNumber || ''}`}
        subtitle={historyData?.building?.name || ''}
      >
        <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
          {!historyData?.history?.length ? (
            <p className="text-slate-400">No assignment history recorded yet.</p>
          ) : (
            historyData.history.map((h) => (
              <div key={h._id} className="py-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {h.residentName || 'Resident'}
                  </span>
                  <StatusBadge value={h.action === 'REMOVED' ? 'REJECTED' : 'APPROVED'} label={h.action} />
                </div>
                <p className="text-slate-500">{h.residentEmail}</p>
                {h.reason && <p className="mt-1 text-slate-600 dark:text-slate-300">{h.reason}</p>}
                <p className="mt-1 text-[11px] text-slate-400">
                  {formatDate(h.occurredAt, true)}
                  {h.performedBy?.name ? ` • By ${h.performedBy.name}` : ''}
                </p>
              </div>
            ))
          )}
        </div>
      </Drawer>
    </div>
  );
};

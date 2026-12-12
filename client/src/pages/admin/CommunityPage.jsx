import { zodResolver } from '@hookform/resolvers/zod';
import {
  Building2,
  CheckCircle2,
  Edit2,
  History,
  Home,
  Inbox,
  Plus,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { SimpleDataTable } from '../../components/common/DataTable';
import { InputField, SelectField, TextareaField } from '../../components/common/FormFields';
import { FormSection } from '../../components/common/FormSection';
import { Drawer, Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';

const TABS = ['buildings', 'households', 'residents', 'requests'];

const buildingSchema = z.object({
  name: z.string().min(1, 'Building name is required'),
  code: z.string().min(1, 'Building code is required').max(24),
  totalFloors: z.coerce.number().int().min(1).max(200),
  address: z.string().optional(),
  lat: z.string().optional(),
  lng: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

const householdSchema = z.object({
  buildingId: z.string().min(1, 'Building is required'),
  householdNumber: z.string().min(1, 'Household number is required'),
  floor: z.string().min(1, 'Floor is required'),
  occupantsCount: z.coerce.number().int().min(1).max(50),
  connectionType: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'COMMON', 'INDUSTRIAL']),
  residentUserId: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

export const CommunityPage = ({ initialTab = 'households' }) => {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = TABS.includes(tabParam) ? tabParam : initialTab;

  const setActiveTab = (nextTab) => {
    setSearchParams({ tab: nextTab });
  };

  // Shared lookup lists
  const [buildingsAll, setBuildingsAll] = useState([]);
  const [allHouseholds, setAllHouseholds] = useState([]);
  const [allResidents, setAllResidents] = useState([]);
  const [unassignedResidents, setUnassignedResidents] = useState([]);
  const [assignmentRequests, setAssignmentRequests] = useState([]);

  // Buildings tab state
  const [buildingsRows, setBuildingsRows] = useState([]);
  const [buildingsMeta, setBuildingsMeta] = useState(null);
  const [buildingsSearch, setBuildingsSearch] = useState('');
  const [buildingsPage, setBuildingsPage] = useState(1);
  const [buildingModalOpen, setBuildingModalOpen] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState(null);

  // Households tab state
  const [householdsRows, setHouseholdsRows] = useState([]);
  const [householdsMeta, setHouseholdsMeta] = useState(null);
  const [householdsSearch, setHouseholdsSearch] = useState('');
  const [householdsPage, setHouseholdsPage] = useState(1);
  const [buildingFilter, setBuildingFilter] = useState('');
  const [floorFilter, setFloorFilter] = useState('');
  const [assignmentFilter, setAssignmentFilter] = useState('');
  const [householdModalOpen, setHouseholdModalOpen] = useState(false);
  const [editingHousehold, setEditingHousehold] = useState(null);

  // Residents tab state
  const [residentsSearch, setResidentsSearch] = useState('');
  const [residentFilter, setResidentFilter] = useState('ALL');
  const [residentsPage, setResidentsPage] = useState(1);

  // Requests tab state
  const [requestStatusFilter, setRequestStatusFilter] = useState('');
  const [requestsSearch, setRequestsSearch] = useState('');

  // Loading state
  const [loading, setLoading] = useState(true);

  // Assign / Reassign modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [targetHouseholdId, setTargetHouseholdId] = useState('');
  const [targetResidentId, setTargetResidentId] = useState('');
  const [assignReason, setAssignReason] = useState('');
  const [allowReassign, setAllowReassign] = useState(false);
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // Remove assignment modal
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeReason, setRemoveReason] = useState('');
  const [submittingRemove, setSubmittingRemove] = useState(false);

  // Review request modal
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewAction, setReviewAction] = useState('APPROVED');
  const [reviewHouseholdId, setReviewHouseholdId] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Assignment history drawer
  const [historyData, setHistoryData] = useState(null);

  const buildingForm = useForm({
    resolver: zodResolver(buildingSchema),
    defaultValues: { totalFloors: 5, status: 'ACTIVE' },
  });

  const householdForm = useForm({
    resolver: zodResolver(householdSchema),
    defaultValues: { occupantsCount: 2, connectionType: 'RESIDENTIAL', status: 'ACTIVE' },
  });

  const loadLookups = async () => {
    try {
      const [bAll, hAll, resAll, unRes, reqRes] = await Promise.all([
        api.get('/buildings', { params: { limit: 100 } }),
        api.get('/households', { params: { limit: 150 } }),
        api.get('/users', { params: { role: 'RESIDENT', limit: 150 } }),
        api.get('/households/unassigned-residents'),
        api.get('/households/assignment-requests'),
      ]);
      setBuildingsAll(bAll.data.data || []);
      setAllHouseholds(hAll.data.data || []);
      setAllResidents(resAll.data.data || []);
      setUnassignedResidents(unRes.data.data || []);
      setAssignmentRequests(reqRes.data.data || []);
    } catch {
      // Handled per-tab when needed
    }
  };

  const loadBuildings = async () => {
    setLoading(true);
    try {
      const res = await api.get('/buildings', {
        params: { page: buildingsPage, limit: 12, search: buildingsSearch || undefined },
      });
      setBuildingsRows(res.data.data || []);
      setBuildingsMeta(res.data.meta);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const loadHouseholds = async () => {
    setLoading(true);
    try {
      const res = await api.get('/households', {
        params: {
          page: householdsPage,
          limit: 12,
          search: householdsSearch || undefined,
          buildingId: buildingFilter || undefined,
          floor: floorFilter || undefined,
          assignmentStatus: assignmentFilter || undefined,
        },
      });
      setHouseholdsRows(res.data.data || []);
      setHouseholdsMeta(res.data.meta);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    if (activeTab === 'buildings') {
      loadBuildings();
    } else if (activeTab === 'households') {
      loadHouseholds();
    } else {
      setLoading(false);
    }
  }, [activeTab, buildingsPage, buildingsSearch, householdsPage, householdsSearch, buildingFilter, floorFilter, assignmentFilter]);

  const refreshAll = async () => {
    await Promise.all([
      loadLookups(),
      activeTab === 'buildings' ? loadBuildings() : loadHouseholds(),
    ]);
  };

  // Building handlers
  const openCreateBuilding = () => {
    setEditingBuilding(null);
    buildingForm.reset({ name: '', code: '', totalFloors: 5, address: '', lat: '', lng: '', status: 'ACTIVE' });
    setBuildingModalOpen(true);
  };

  const openEditBuilding = (b) => {
    setEditingBuilding(b);
    buildingForm.reset({
      name: b.name,
      code: b.code,
      totalFloors: b.totalFloors,
      address: b.address || '',
      lat: b.location?.lat ?? '',
      lng: b.location?.lng ?? '',
      status: b.status || 'ACTIVE',
    });
    setBuildingModalOpen(true);
  };

  const onSaveBuilding = async (values) => {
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
      if (editingBuilding) {
        await api.put(`/buildings/${editingBuilding._id}`, payload);
        toast.success('Building updated');
      } else {
        await api.post('/buildings', payload);
        toast.success('Building created');
      }
      setBuildingModalOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  // Household handlers
  const openCreateHousehold = () => {
    setEditingHousehold(null);
    householdForm.reset({
      buildingId: buildingsAll[0]?._id || '',
      householdNumber: '',
      floor: 'Floor 1',
      occupantsCount: 2,
      connectionType: 'RESIDENTIAL',
      residentUserId: '',
      status: 'ACTIVE',
    });
    setHouseholdModalOpen(true);
  };

  const openEditHousehold = (h) => {
    setEditingHousehold(h);
    householdForm.reset({
      buildingId: h.buildingId?._id || '',
      householdNumber: h.householdNumber,
      floor: h.floor,
      occupantsCount: h.occupantsCount,
      connectionType: h.connectionType,
      residentUserId: h.residentUserId?._id || '',
      status: h.status || 'ACTIVE',
    });
    setHouseholdModalOpen(true);
  };

  const onSaveHousehold = async (values) => {
    const payload = { ...values, residentUserId: values.residentUserId || null };
    try {
      if (editingHousehold) {
        await api.put(`/households/${editingHousehold._id}`, payload);
        toast.success('Household updated');
      } else {
        await api.post('/households', payload);
        toast.success('Household created');
      }
      setHouseholdModalOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  // Assignment handlers
  const availableHouseholds = useMemo(
    () => allHouseholds.filter((h) => !h.residentUserId),
    [allHouseholds]
  );

  const openAssignFromHousehold = (h) => {
    setTargetHouseholdId(h._id);
    setTargetResidentId(h.residentUserId?._id || '');
    setAllowReassign(Boolean(h.residentUserId));
    setAssignReason('');
    setAssignModalOpen(true);
  };

  const openAssignFromResident = (resident) => {
    setTargetHouseholdId(resident.householdId?._id || resident.householdId || availableHouseholds[0]?._id || '');
    setTargetResidentId(resident._id);
    setAllowReassign(Boolean(resident.householdId));
    setAssignReason('');
    setAssignModalOpen(true);
  };

  const onAssignSubmit = async (e) => {
    e.preventDefault();
    if (!targetHouseholdId || !targetResidentId) {
      toast.error('Select both a household and a resident');
      return;
    }
    setSubmittingAssign(true);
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
    } finally {
      setSubmittingAssign(false);
    }
  };

  const onRemoveSubmit = async (e) => {
    e.preventDefault();
    if (!removeTarget) return;
    setSubmittingRemove(true);
    try {
      await api.post(`/households/${removeTarget._id}/remove-resident`, {
        reason: removeReason || 'Removed by organization administrator',
      });
      toast.success('Resident assignment removed');
      setRemoveTarget(null);
      setRemoveReason('');
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmittingRemove(false);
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

  // Review request handlers
  const openReview = (req, action) => {
    setReviewTarget(req);
    setReviewAction(action);
    const matching = availableHouseholds.find(
      (h) =>
        h.householdNumber?.toLowerCase() === req.requestedHouseholdNumber?.toLowerCase() &&
        (!req.buildingId?._id || h.buildingId?._id === req.buildingId?._id)
    );
    setReviewHouseholdId(matching?._id || availableHouseholds[0]?._id || '');
    setRejectionReason('');
  };

  const onReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingReview(true);
    try {
      await api.put(`/households/assignment-requests/${reviewTarget._id}/review`, {
        status: reviewAction,
        householdId: reviewAction === 'APPROVED' ? reviewHouseholdId : undefined,
        rejectionReason: reviewAction === 'REJECTED' ? rejectionReason : undefined,
      });
      toast.success(
        reviewAction === 'APPROVED'
          ? 'Assignment request approved and household linked'
          : 'Assignment request rejected'
      );
      setReviewTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmittingReview(false);
    }
  };

  // Filtered Residents list (assigned + unassigned)
  const householdByResidentId = useMemo(() => {
    const map = new Map();
    allHouseholds.forEach((h) => {
      if (h.residentUserId?._id) {
        map.set(h.residentUserId._id, h);
      }
    });
    return map;
  }, [allHouseholds]);

  const filteredResidents = useMemo(() => {
    const q = residentsSearch.trim().toLowerCase();
    return allResidents.filter((r) => {
      const linkedHousehold = householdByResidentId.get(r._id);
      const isAssigned = Boolean(linkedHousehold || r.householdId);
      if (residentFilter === 'UNASSIGNED' && isAssigned) return false;
      if (residentFilter === 'ASSIGNED' && !isAssigned) return false;
      if (!q) return true;
      return (
        r.name?.toLowerCase().includes(q) ||
        r.email?.toLowerCase().includes(q) ||
        linkedHousehold?.householdNumber?.toLowerCase().includes(q)
      );
    });
  }, [allResidents, householdByResidentId, residentFilter, residentsSearch]);

  const paginatedResidents = useMemo(() => {
    const limit = 12;
    const start = (residentsPage - 1) * limit;
    return filteredResidents.slice(start, start + limit);
  }, [filteredResidents, residentsPage]);

  const residentsMeta = useMemo(
    () => ({
      page: residentsPage,
      limit: 12,
      total: filteredResidents.length,
      totalPages: Math.max(1, Math.ceil(filteredResidents.length / 12)),
    }),
    [filteredResidents.length, residentsPage]
  );

  // Filtered Assignment Requests
  const filteredRequests = useMemo(() => {
    const q = requestsSearch.trim().toLowerCase();
    return assignmentRequests.filter((r) => {
      if (requestStatusFilter && r.status !== requestStatusFilter) return false;
      if (!q) return true;
      return (
        r.residentUserId?.name?.toLowerCase().includes(q) ||
        r.residentUserId?.email?.toLowerCase().includes(q) ||
        r.requestedHouseholdNumber?.toLowerCase().includes(q) ||
        r.buildingId?.name?.toLowerCase().includes(q)
      );
    });
  }, [assignmentRequests, requestStatusFilter, requestsSearch]);

  const pendingReqCount = assignmentRequests.filter((r) => r.status === 'PENDING').length;

  // Columns
  const buildingColumns = [
    {
      key: 'name',
      label: 'Building',
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <p className="font-medium text-slate-900 dark:text-white">{r.name}</p>
            <p className="text-xs text-slate-400">Code: {r.code}</p>
          </div>
        </div>
      ),
    },
    { key: 'totalFloors', label: 'Floors', render: (r) => `${r.totalFloors} Floors` },
    { key: 'address', label: 'Address', render: (r) => r.address || '—' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <Button size="sm" variant="ghost" icon={Edit2} onClick={() => openEditBuilding(r)}>
          Edit
        </Button>
      ),
    },
  ];

  const householdColumns = [
    {
      key: 'householdNumber',
      label: 'Household',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{r.householdNumber}</p>
          <p className="text-xs text-slate-500">
            {r.buildingId?.name || 'Building'} • {r.floor}
          </p>
        </div>
      ),
    },
    {
      key: 'resident',
      label: 'Assigned Resident',
      render: (r) =>
        r.residentUserId ? (
          <div>
            <p className="font-medium text-slate-900 dark:text-white">{r.residentUserId.name}</p>
            <p className="text-xs text-slate-500">{r.residentUserId.email}</p>
          </div>
        ) : (
          <StatusBadge value="PENDING" label="Unassigned" />
        ),
    },
    { key: 'occupants', label: 'Occupants', render: (r) => `${r.occupantsCount} members` },
    {
      key: 'status',
      label: 'Type & Status',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge value={r.connectionType} />
          <StatusBadge value={r.status} />
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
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
          <Button size="sm" variant="ghost" icon={Edit2} onClick={() => openEditHousehold(r)}>
            Edit
          </Button>
        </div>
      ),
    },
  ];

  const residentColumns = [
    {
      key: 'name',
      label: 'Resident',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{r.name}</p>
          <p className="text-xs text-slate-500">{r.email}</p>
        </div>
      ),
    },
    { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
    {
      key: 'household',
      label: 'Household Assignment',
      render: (r) => {
        const hh = householdByResidentId.get(r._id);
        return hh ? (
          <div>
            <p className="font-medium text-slate-900 dark:text-white">{hh.householdNumber}</p>
            <p className="text-xs text-slate-500">
              {hh.buildingId?.name || ''} • {hh.floor}
            </p>
          </div>
        ) : (
          <StatusBadge value="PENDING" label="Unassigned" />
        );
      },
    },
    { key: 'status', label: 'Account', render: (r) => <StatusBadge value={r.status || 'ACTIVE'} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => {
        const hh = householdByResidentId.get(r._id);
        return (
          <Button
            size="sm"
            variant={hh ? 'secondary' : 'primary'}
            icon={UserPlus}
            onClick={() => openAssignFromResident(r)}
          >
            {hh ? 'Reassign' : 'Assign Household'}
          </Button>
        );
      },
    },
  ];

  const requestColumns = [
    {
      key: 'resident',
      label: 'Resident',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{r.residentUserId?.name || 'Resident'}</p>
          <p className="text-xs text-slate-500">{r.residentUserId?.email}</p>
        </div>
      ),
    },
    {
      key: 'requested',
      label: 'Requested Unit',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{r.requestedHouseholdNumber}</p>
          <p className="text-xs text-slate-500">
            {r.buildingId?.name || 'Any Building'} {r.requestedFloor ? `• ${r.requestedFloor}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'notes',
      label: 'Occupants & Notes',
      render: (r) => (
        <div>
          <p className="text-slate-700 dark:text-slate-200">{r.occupantsCount || 1} occupant(s)</p>
          {r.notes && <p className="max-w-xs truncate text-xs text-slate-500">{r.notes}</p>}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge value={r.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) =>
        r.status === 'PENDING' ? (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" icon={CheckCircle2} onClick={() => openReview(r, 'APPROVED')}>
              Approve & Assign
            </Button>
            <Button size="sm" variant="danger" icon={XCircle} onClick={() => openReview(r, 'REJECTED')}>
              Reject
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-500">
            {r.assignedHouseholdId
              ? `Assigned: ${r.assignedHouseholdId.householdNumber}`
              : r.rejectionReason || 'Reviewed'}
          </span>
        ),
    },
  ];

  const householdFilterCount = [buildingFilter, floorFilter, assignmentFilter].filter(Boolean).length;

  const tabs = [
    { id: 'buildings', label: 'Buildings', count: buildingsAll.length, icon: Building2 },
    { id: 'households', label: 'Households', count: allHouseholds.length, icon: Home },
    {
      id: 'residents',
      label: 'Residents',
      count: allResidents.length,
      badge: unassignedResidents.length > 0 ? `${unassignedResidents.length} unassigned` : null,
      icon: Users,
    },
    {
      id: 'requests',
      label: 'Assignment Requests',
      count: assignmentRequests.length,
      badge: pendingReqCount > 0 ? `${pendingReqCount} pending` : null,
      icon: Inbox,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Community Management"
        description="Manage buildings, households, resident assignments, and pending onboarding requests in one place."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Community' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {activeTab === 'buildings' ? (
              <Button icon={Plus} onClick={openCreateBuilding}>
                Add Building
              </Button>
            ) : (
              <Button icon={Plus} onClick={openCreateHousehold}>
                Add Household
              </Button>
            )}
          </div>
        }
      />

      {/* Clean segmented tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-sky-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {t.count}
              </span>
              {t.badge && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    active ? 'bg-amber-400 text-slate-900' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'buildings' && (
        <SimpleDataTable
          columns={buildingColumns}
          data={buildingsRows}
          loading={loading}
          meta={buildingsMeta}
          onPageChange={setBuildingsPage}
          searchValue={buildingsSearch}
          onSearchChange={(v) => {
            setBuildingsPage(1);
            setBuildingsSearch(v);
          }}
          searchPlaceholder="Search building name or code..."
          emptyTitle="No buildings added"
          emptyDescription="Add your first residential or commercial building to start assigning households."
        />
      )}

      {activeTab === 'households' && (
        <SimpleDataTable
          columns={householdColumns}
          data={householdsRows}
          loading={loading}
          meta={householdsMeta}
          onPageChange={setHouseholdsPage}
          searchValue={householdsSearch}
          onSearchChange={(v) => {
            setHouseholdsPage(1);
            setHouseholdsSearch(v);
          }}
          searchPlaceholder="Search household unit, floor, or building..."
          activeFilterCount={householdFilterCount}
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={buildingFilter}
                onChange={(e) => {
                  setHouseholdsPage(1);
                  setBuildingFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Buildings</option>
                {buildingsAll.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={floorFilter}
                onChange={(e) => {
                  setHouseholdsPage(1);
                  setFloorFilter(e.target.value);
                }}
                placeholder="Floor (e.g. Floor 1)"
                className="w-36 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={assignmentFilter}
                onChange={(e) => {
                  setHouseholdsPage(1);
                  setAssignmentFilter(e.target.value);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Assignments</option>
                <option value="ASSIGNED">Assigned Only</option>
                <option value="UNASSIGNED">Available (Unassigned)</option>
              </select>
              {householdFilterCount > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setBuildingFilter('');
                    setFloorFilter('');
                    setAssignmentFilter('');
                    setHouseholdsPage(1);
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          }
        />
      )}

      {activeTab === 'residents' && (
        <SimpleDataTable
          columns={residentColumns}
          data={paginatedResidents}
          loading={loading}
          meta={residentsMeta}
          onPageChange={setResidentsPage}
          searchValue={residentsSearch}
          onSearchChange={(v) => {
            setResidentsPage(1);
            setResidentsSearch(v);
          }}
          searchPlaceholder="Search resident name, email, or unit..."
          activeFilterCount={residentFilter !== 'ALL' ? 1 : 0}
          filters={
            <select
              value={residentFilter}
              onChange={(e) => {
                setResidentsPage(1);
                setResidentFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ALL">All Residents</option>
              <option value="UNASSIGNED">Unassigned Only</option>
              <option value="ASSIGNED">Assigned Only</option>
            </select>
          }
          emptyTitle="No matching residents"
          emptyDescription="No resident accounts match your current search or filter."
        />
      )}

      {activeTab === 'requests' && (
        <SimpleDataTable
          columns={requestColumns}
          data={filteredRequests}
          loading={loading}
          searchValue={requestsSearch}
          onSearchChange={setRequestsSearch}
          searchPlaceholder="Search resident or requested unit..."
          activeFilterCount={requestStatusFilter ? 1 : 0}
          filters={
            <select
              value={requestStatusFilter}
              onChange={(e) => setRequestStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Request Statuses</option>
              <option value="PENDING">Pending Review</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          }
          emptyTitle="No assignment requests"
          emptyDescription="Requests submitted by newly registered residents will appear here."
        />
      )}

      {/* Building Modal */}
      <Modal
        open={buildingModalOpen}
        onClose={() => setBuildingModalOpen(false)}
        title={editingBuilding ? 'Edit Building' : 'Add Building'}
        subtitle="Configure building structure and optional location coordinates."
      >
        <form onSubmit={buildingForm.handleSubmit(onSaveBuilding)} className="space-y-4">
          <FormSection title="Building Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                label="Building Name"
                placeholder="Tower A"
                error={buildingForm.formState.errors.name?.message}
                {...buildingForm.register('name')}
              />
              <InputField
                label="Building Code"
                placeholder="BLD-A"
                error={buildingForm.formState.errors.code?.message}
                {...buildingForm.register('code')}
              />
              <InputField
                label="Total Floors"
                type="number"
                min="1"
                error={buildingForm.formState.errors.totalFloors?.message}
                {...buildingForm.register('totalFloors')}
              />
              <SelectField
                label="Status"
                options={[
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'INACTIVE', label: 'Inactive' },
                ]}
                {...buildingForm.register('status')}
              />
            </div>
            <InputField
              label="Address"
              placeholder="North Wing, Green Valley"
              {...buildingForm.register('address')}
            />
          </FormSection>

          <FormSection title="Location Coordinates (Optional)" description="Used to plot buildings on the community map.">
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label="Latitude" placeholder="12.9716" {...buildingForm.register('lat')} />
              <InputField label="Longitude" placeholder="77.5946" {...buildingForm.register('lng')} />
            </div>
          </FormSection>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBuildingModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={buildingForm.formState.isSubmitting}>
              {editingBuilding ? 'Save Building' : 'Create Building'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Household Modal */}
      <Modal
        open={householdModalOpen}
        onClose={() => setHouseholdModalOpen(false)}
        title={editingHousehold ? 'Edit Household' : 'Add Household'}
      >
        <form onSubmit={householdForm.handleSubmit(onSaveHousehold)} className="space-y-4">
          <FormSection title="Unit Information">
            <SelectField
              label="Building"
              placeholder="Select building"
              disabled={Boolean(editingHousehold)}
              options={buildingsAll.map((b) => ({ value: b._id, label: `${b.name} (${b.code})` }))}
              error={householdForm.formState.errors.buildingId?.message}
              {...householdForm.register('buildingId')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                label="Unit Number"
                placeholder="A-101"
                error={householdForm.formState.errors.householdNumber?.message}
                {...householdForm.register('householdNumber')}
              />
              <InputField
                label="Floor"
                placeholder="Floor 1"
                error={householdForm.formState.errors.floor?.message}
                {...householdForm.register('floor')}
              />
              <InputField
                label="Occupants"
                type="number"
                min="1"
                error={householdForm.formState.errors.occupantsCount?.message}
                {...householdForm.register('occupantsCount')}
              />
              <SelectField
                label="Connection Type"
                options={[
                  { value: 'RESIDENTIAL', label: 'Residential' },
                  { value: 'COMMERCIAL', label: 'Commercial' },
                  { value: 'COMMON', label: 'Common Area' },
                  { value: 'INDUSTRIAL', label: 'Industrial' },
                ]}
                {...householdForm.register('connectionType')}
              />
            </div>
          </FormSection>

          <FormSection title="Occupancy & Status">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Assign Resident (Optional)"
                placeholder="Unassigned"
                options={allResidents.map((r) => ({ value: r._id, label: `${r.name} (${r.email})` }))}
                {...householdForm.register('residentUserId')}
              />
              <SelectField
                label="Status"
                options={[
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'INACTIVE', label: 'Inactive' },
                ]}
                {...householdForm.register('status')}
              />
            </div>
          </FormSection>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setHouseholdModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={householdForm.formState.isSubmitting}>
              {editingHousehold ? 'Save Household' : 'Create Household'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign / Reassign Modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="Assign Resident to Household"
        subtitle="Connects the resident account with this unit's meter readings and billing."
      >
        <form onSubmit={onAssignSubmit} className="space-y-4">
          <SelectField
            label="Household"
            placeholder="Select household"
            value={targetHouseholdId}
            onChange={(e) => setTargetHouseholdId(e.target.value)}
            options={allHouseholds.map((h) => ({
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
              label: `${r.name} (${r.email})${householdByResidentId.has(r._id) ? ' [Assigned]' : ' [Unassigned]'}`,
            }))}
            required
          />
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={allowReassign}
              onChange={(e) => setAllowReassign(e.target.checked)}
              className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            Allow reassignment if resident or household already has a link (history preserved)
          </label>
          <InputField
            label="Reason / Note"
            placeholder="New resident move-in or verified request"
            value={assignReason}
            onChange={(e) => setAssignReason(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submittingAssign}>
              Confirm Assignment
            </Button>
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
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Unassign <strong>{removeTarget?.residentUserId?.name}</strong> from unit{' '}
            <strong>{removeTarget?.householdNumber}</strong>? Full historical logs will be preserved.
          </p>
          <InputField
            label="Reason for Removal"
            placeholder="Resident moved out / Assignment updated"
            value={removeReason}
            onChange={(e) => setRemoveReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={submittingRemove}>
              Remove Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Review Request Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`${reviewAction === 'APPROVED' ? 'Approve' : 'Reject'} Assignment Request`}
      >
        <form onSubmit={onReviewSubmit} className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/50">
            <p className="font-medium text-slate-900 dark:text-white">
              {reviewTarget?.residentUserId?.name} ({reviewTarget?.residentUserId?.email})
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              Requested Unit: <strong>{reviewTarget?.requestedHouseholdNumber}</strong>{' '}
              {reviewTarget?.buildingId?.name ? `• ${reviewTarget.buildingId.name}` : ''}
            </p>
          </div>
          {reviewAction === 'APPROVED' ? (
            <SelectField
              label="Select Household to Assign"
              placeholder="Choose available household"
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
              placeholder="Explain why this request could not be approved..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              required
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={reviewAction === 'REJECTED' ? 'danger' : 'primary'}
              loading={submittingReview}
            >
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
            <p className="py-4 text-slate-400">No assignment history recorded yet.</p>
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

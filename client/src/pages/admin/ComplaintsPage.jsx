import { Eye, MessageSquarePlus, Plus, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { InputField, SelectField, TextareaField } from '../../components/common/FormFields';
import { Drawer, Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { COMPLAINT_CATEGORIES, ROLES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

export const ComplaintsPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [category, setCategory] = useState('WATER_LEAKAGE');
  const [priority, setPriority] = useState('MEDIUM');
  const [locationDescription, setLocationDescription] = useState('');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [files, setFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [detail, setDetail] = useState(null);
  const [assignStaffId, setAssignStaffId] = useState('');
  const [nextStatus, setNextStatus] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [commentText, setCommentText] = useState('');

  const canManage = [ROLES.ORG_ADMIN, ROLES.WATER_MANAGER, ROLES.MAINTENANCE_STAFF].includes(
    user?.role
  );

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/complaints', {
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
    if ([ROLES.ORG_ADMIN, ROLES.WATER_MANAGER].includes(user?.role)) {
      api
        .get('/users?role=MAINTENANCE_STAFF&limit=100')
        .then((res) => setStaffList(res.data.data || []))
        .catch(() => {});
    }
  }, [user?.role]);

  const onCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('category', category);
      fd.append('priority', priority);
      fd.append('locationDescription', locationDescription);
      fd.append('description', description);
      if (lat) fd.append('lat', lat);
      if (lng) fd.append('lng', lng);
      for (const f of files) fd.append('photos', f);

      await api.post('/complaints', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Complaint submitted');
      setCreateOpen(false);
      setLocationDescription('');
      setDescription('');
      setFiles([]);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = (c) => {
    setDetail(c);
    setAssignStaffId(c.assignedStaffId?._id || '');
    setNextStatus(c.status);
    setResolutionNotes(c.resolutionNotes || '');
  };

  const onUpdate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put(`/complaints/${detail._id}`, {
        status: nextStatus,
        assignedStaffId: assignStaffId || null,
        resolutionNotes,
      });
      toast.success('Complaint updated');
      setDetail(res.data.data);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const res = await api.post(`/complaints/${detail._id}/comments`, { text: commentText });
      setDetail((d) => ({ ...d, comments: res.data.data.comments }));
      setCommentText('');
      toast.success('Comment posted');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'complaintCode',
      label: 'Complaint',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
            {r.complaintCode}
          </p>
          <p className="text-xs text-slate-500">{r.category.replace(/_/g, ' ')}</p>
        </div>
      ),
    },
    {
      key: 'locationDescription',
      label: 'Location & Reporter',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-900 dark:text-white">{r.locationDescription}</p>
          <p className="text-slate-500">{r.reporterUserId?.name || '—'}</p>
        </div>
      ),
    },
    { key: 'priority', label: 'Priority', render: (r) => <StatusBadge value={r.priority} /> },
    {
      key: 'assignedStaffId',
      label: 'Assigned Staff',
      render: (r) => r.assignedStaffId?.name || 'Unassigned',
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'createdAt', label: 'Submitted', render: (r) => formatDate(r.createdAt) },
    {
      key: 'actions',
      label: 'Details',
      render: (r) => (
        <Button size="sm" variant="secondary" icon={Eye} onClick={() => openDetail(r)}>
          View
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Maintenance & Leakage Complaints"
        description="Report water leakages or infrastructure defects, upload photos, and track resolution."
        breadcrumbs={[{ label: 'Complaints' }]}
        actions={
          <Button icon={Plus} onClick={() => setCreateOpen(true)}>
            Report Issue
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={
          search.trim()
            ? rows.filter(
                (r) =>
                  r.description?.toLowerCase().includes(search.toLowerCase()) ||
                  r.locationDescription?.toLowerCase().includes(search.toLowerCase()) ||
                  r.category?.toLowerCase().includes(search.toLowerCase())
              )
            : rows
        }
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        searchValue={search}
        onSearchChange={(v) => {
          setPage(1);
          setSearch(v);
        }}
        searchPlaceholder="Search location, category, or issue..."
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
            <option value="SUBMITTED">Submitted</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
        }
      />

      {/* Submit Complaint Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Submit Water Complaint">
        <form onSubmit={onCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={COMPLAINT_CATEGORIES}
            />
            <SelectField
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              options={[
                { value: 'LOW', label: 'Low' },
                { value: 'MEDIUM', label: 'Medium' },
                { value: 'HIGH', label: 'High' },
                { value: 'CRITICAL', label: 'Critical' },
              ]}
            />
          </div>
          <InputField
            label="Location"
            placeholder="Block A, 2nd Floor Corridor / Utility Shaft"
            value={locationDescription}
            onChange={(e) => setLocationDescription(e.target.value)}
            required
          />
          <TextareaField
            label="Issue Description"
            placeholder="Describe the leak, pressure drop, or damage..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField label="Latitude (optional)" type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} />
            <InputField label="Longitude (optional)" type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Attach Photos (JPG, PNG, WEBP — max 4)
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
              className="block w-full rounded-lg border border-slate-300 p-2 text-xs dark:border-slate-700"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting} icon={Wrench}>
              Submit Complaint
            </Button>
          </div>
        </form>
      </Modal>

      {/* Complaint Detail Drawer */}
      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.complaintCode || 'Complaint'}
        subtitle={detail?.category?.replace(/_/g, ' ')}
      >
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-800/50">
              <div className="mb-2 flex items-center gap-2">
                <StatusBadge value={detail.priority} />
                <StatusBadge value={detail.status} />
              </div>
              <p className="font-semibold text-slate-900 dark:text-white">
                {detail.locationDescription}
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{detail.description}</p>
              {detail.resolutionNotes && (
                <p className="mt-2 rounded bg-emerald-50 p-2 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <strong>Resolution:</strong> {detail.resolutionNotes}
                </p>
              )}
            </div>

            {detail.photos?.length > 0 && (
              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                  Attached Photos
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {detail.photos.map((src) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer">
                      <img src={src} alt="Complaint evidence" className="h-24 w-full rounded-lg object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {canManage && (
              <form onSubmit={onUpdate} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <h4 className="font-semibold uppercase tracking-wider text-slate-500">
                  Update & Assign
                </h4>
                {staffList.length > 0 && (
                  <SelectField
                    label="Assign Maintenance Staff"
                    placeholder="Select staff"
                    value={assignStaffId}
                    onChange={(e) => setAssignStaffId(e.target.value)}
                    options={staffList.map((s) => ({ value: s._id, label: s.name }))}
                  />
                )}
                <SelectField
                  label="Status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                  options={[
                    { value: 'SUBMITTED', label: 'Submitted' },
                    { value: 'ASSIGNED', label: 'Assigned' },
                    { value: 'IN_PROGRESS', label: 'In Progress' },
                    { value: 'RESOLVED', label: 'Resolved' },
                    { value: 'CLOSED', label: 'Closed' },
                  ]}
                />
                <TextareaField
                  label="Resolution Notes"
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                />
                <Button type="submit" size="sm" className="w-full">
                  Save Complaint Update
                </Button>
              </form>
            )}

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                Updates & Comments
              </h4>
              <div className="mb-3 max-h-40 space-y-2 overflow-y-auto">
                {!detail.comments?.length ? (
                  <p className="text-slate-400">No comments yet.</p>
                ) : (
                  detail.comments.map((c) => (
                    <div key={c._id} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                      <div className="flex justify-between font-semibold">
                        <span>{c.authorName}</span>
                        <span className="text-slate-400">{formatDate(c.createdAt, true)}</span>
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{c.text}</p>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={onAddComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write an update..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <Button type="submit" size="sm" icon={MessageSquarePlus}>
                  Post
                </Button>
              </form>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};

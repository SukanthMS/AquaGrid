import { CheckCircle2, ChevronLeft, ChevronRight, Wrench } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { SelectField, TextareaField } from '../../components/common/FormFields';
import { FormSection } from '../../components/common/FormSection';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { SearchBar } from '../../components/common/SearchFilter';
import { EmptyState, LoadingState } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';

const PAGE_SIZE = 8;

export const MaintenanceTasksPage = ({ completedOnly = false }) => {
  const { toast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('IN_PROGRESS');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [repairDetails, setRepairDetails] = useState('');
  const [completionReport, setCompletionReport] = useState('');
  const [photos, setPhotos] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/maintenance/tasks', {
        params: completedOnly ? { status: 'COMPLETED', limit: 100 } : { limit: 100 },
      });
      const list = res.data.data || [];
      setTasks(completedOnly ? list : list.filter((t) => t.status !== 'COMPLETED'));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
    load();
  }, [completedOnly]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (t) =>
        t.complaintId?.description?.toLowerCase().includes(q) ||
        t.complaintId?.locationDescription?.toLowerCase().includes(q) ||
        t.complaintId?.category?.toLowerCase().includes(q)
    );
  }, [tasks, search]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));
  const paginatedTasks = filteredTasks.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openTask = (t) => {
    setSelected(t);
    setStatus(t.status === 'ASSIGNED' ? 'IN_PROGRESS' : t.status);
    setInspectionNotes(t.inspectionNotes || '');
    setRepairDetails(t.repairDetails || '');
    setCompletionReport(t.completionReport || '');
    setPhotos([]);
  };

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('status', status);
      fd.append('inspectionNotes', inspectionNotes);
      fd.append('repairDetails', repairDetails);
      fd.append('completionReport', completionReport);
      for (const f of photos) fd.append('photos', f);

      await api.put(`/maintenance/tasks/${selected._id}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Maintenance task updated');
      setSelected(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={completedOnly ? 'Completed Tasks' : 'My Maintenance Tasks'}
        description="Inspect reported water issues, document repairs, and upload completion photos."
        breadcrumbs={[{ label: 'Maintenance', to: '/maintenance' }, { label: completedOnly ? 'Completed' : 'Tasks' }]}
      />

      <div className="flex items-center justify-between gap-3">
        <SearchBar
          value={search}
          onChange={(v) => {
            setPage(1);
            setSearch(v);
          }}
          placeholder="Search location, issue category, or description..."
        />
        <span className="text-xs text-slate-500">
          {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
        </span>
      </div>

      {loading ? (
        <LoadingState rows={4} />
      ) : !paginatedTasks.length ? (
        <EmptyState
          icon={Wrench}
          title={completedOnly ? 'No completed tasks yet' : 'No active assigned tasks'}
          description="Tasks assigned from water leakage and maintenance complaints will appear here."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {paginatedTasks.map((t) => (
              <Card
                key={t._id}
                title={t.complaintId?.category?.replace(/_/g, ' ') || 'Maintenance Task'}
                subtitle={t.complaintId?.locationDescription || 'Location details'}
                action={<StatusBadge value={t.status} />}
              >
                <div className="space-y-3 text-xs">
                  <p className="text-sm text-slate-700 dark:text-slate-200">{t.complaintId?.description}</p>
                  {t.inspectionNotes && (
                    <p className="text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">Inspection:</strong> {t.inspectionNotes}
                    </p>
                  )}
                  {t.repairDetails && (
                    <p className="text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">Repair:</strong> {t.repairDetails}
                    </p>
                  )}
                  {t.completionReport && (
                    <p className="text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white">Completion:</strong> {t.completionReport}
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[11px] text-slate-400">Assigned {formatDate(t.createdAt, true)}</span>
                    {t.status !== 'COMPLETED' && (
                      <Button size="sm" icon={CheckCircle2} onClick={() => openTask(t)}>
                        Update Task
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  icon={ChevronLeft}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= totalPages}
                  icon={ChevronRight}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Update Maintenance Report"
        subtitle={selected?.complaintId?.locationDescription}
      >
        <form onSubmit={onSave} className="space-y-4">
          <FormSection title="Status & Inspection">
            <SelectField
              label="Task Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={[
                { value: 'ASSIGNED', label: 'Assigned' },
                { value: 'IN_PROGRESS', label: 'In Progress' },
                { value: 'COMPLETED', label: 'Completed (Resolves Complaint)' },
              ]}
            />
            <TextareaField
              label="Inspection Results"
              value={inspectionNotes}
              onChange={(e) => setInspectionNotes(e.target.value)}
              placeholder="Root cause found during inspection..."
            />
          </FormSection>

          <FormSection title="Repair & Evidence">
            <TextareaField
              label="Repair Details"
              value={repairDetails}
              onChange={(e) => setRepairDetails(e.target.value)}
              placeholder="Replaced 25mm PVC elbow & sealed joint..."
            />
            <TextareaField
              label="Completion Report"
              value={completionReport}
              onChange={(e) => setCompletionReport(e.target.value)}
              placeholder="Pressure verified and leak resolved..."
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Upload Photos (Optional)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => setPhotos(Array.from(e.target.files || []))}
                className="block w-full rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
              />
            </div>
          </FormSection>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Report
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

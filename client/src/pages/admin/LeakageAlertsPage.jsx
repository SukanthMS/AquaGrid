import { CheckCircle2, Eye, Play, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { SelectField, TextareaField } from '../../components/common/FormFields';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';

export const LeakageAlertsPage = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState(null);
  const [nextStatus, setNextStatus] = useState('ACKNOWLEDGED');
  const [resolutionNotes, setResolutionNotes] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/alerts', {
        params: {
          page,
          limit: 15,
          status: statusFilter || undefined,
          severity: severityFilter || undefined,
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

  useEffect(() => {
    load();
  }, [page, statusFilter, severityFilter]);

  const runScan = async () => {
    setScanning(true);
    try {
      const res = await api.post('/alerts/run-scan', { days: 7 });
      toast.success(res.data.message);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setScanning(false);
    }
  };

  const openManage = (alert) => {
    setSelected(alert);
    setNextStatus(alert.status === 'NEW' ? 'ACKNOWLEDGED' : alert.status);
    setResolutionNotes(alert.resolutionNotes || '');
  };

  const onUpdate = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/alerts/${selected._id}`, { status: nextStatus, resolutionNotes });
      toast.success('Alert status updated');
      setSelected(null);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'alertCode',
      label: 'Alert',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
            {r.alertCode}
          </p>
          <p className="text-xs text-slate-500">{r.category.replace(/_/g, ' ')}</p>
        </div>
      ),
    },
    {
      key: 'target',
      label: 'Entity',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-900 dark:text-white">
            {r.meterId?.meterCode || r.tankId?.name || r.buildingId?.name || 'Organization'}
          </p>
          <p className="text-slate-500">
            {r.householdId ? `Unit ${r.householdId.householdNumber}` : r.buildingId?.name || ''}
          </p>
        </div>
      ),
    },
    {
      key: 'values',
      label: 'Detected vs Expected',
      render: (r) => (
        <span className="text-xs">
          <strong className="text-rose-600">{r.detectedValue}</strong> vs {r.expectedValue} {r.unit}
        </span>
      ),
    },
    { key: 'severity', label: 'Severity', render: (r) => <StatusBadge value={r.severity} /> },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'detectedAt', label: 'Detected', render: (r) => formatDate(r.detectedAt, true) },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <Button size="sm" variant="secondary" icon={Eye} onClick={() => openManage(r)}>
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Leakage & Anomaly Alerts"
        description="Statistical anomaly detection across meter spikes, night usage, building imbalance, and tank drops."
        breadcrumbs={[{ label: 'Leakage Alerts' }]}
        actions={
          <Button icon={Play} loading={scanning} onClick={runScan}>
            Run Building Imbalance Scan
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
          <>
            <select
              value={severityFilter}
              onChange={(e) => {
                setPage(1);
                setSeverityFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Severities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Statuses</option>
              <option value="NEW">New</option>
              <option value="ACKNOWLEDGED">Acknowledged</option>
              <option value="INVESTIGATING">Investigating</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DISMISSED">Dismissed</option>
            </select>
          </>
        }
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Anomaly ${selected?.alertCode || ''}`}
        subtitle={selected?.category?.replace(/_/g, ' ')}
      >
        {selected && (
          <form onSubmit={onUpdate} className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-4 w-4" /> Explanation
              </p>
              <p className="mt-1">{selected.explanation}</p>
              <p className="mt-2 font-semibold">Recommended Action:</p>
              <p>{selected.recommendedAction}</p>
            </div>

            <SelectField
              label="Alert Status"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              options={[
                { value: 'NEW', label: 'New' },
                { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
                { value: 'INVESTIGATING', label: 'Investigating' },
                { value: 'RESOLVED', label: 'Resolved' },
                { value: 'DISMISSED', label: 'Dismissed (False Positive)' },
              ]}
            />
            <TextareaField
              label="Investigation / Resolution Notes"
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Document physical inspection findings..."
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setSelected(null)}>
                Cancel
              </Button>
              <Button type="submit" icon={CheckCircle2}>
                Update Alert
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

import { Download, FileSpreadsheet, FileText, Gauge, Receipt, ShieldAlert, Waves, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/States';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatCurrency, formatLitres, formatVolumeM3 } from '../../utils/formatters';

const REPORT_OPTIONS = [
  { value: 'daily-consumption', label: 'Daily Water Consumption Report' },
  { value: 'monthly-consumption', label: 'Monthly Water Consumption Report' },
  { value: 'building-wise', label: 'Building-wise Consumption Report' },
  { value: 'household-wise', label: 'Household-wise Consumption Report' },
  { value: 'distribution', label: 'Water Distribution Report' },
  { value: 'tank-monitoring', label: 'Tank Monitoring Report' },
  { value: 'leakage-alerts', label: 'Leakage & Anomaly Report' },
  { value: 'maintenance', label: 'Maintenance & Complaints Report' },
  { value: 'billing', label: 'Water Billing Report' },
  { value: 'water-shortage', label: 'Water Shortage Report' },
];

export const AnalyticsReportsPage = () => {
  const { toast } = useToast();
  const [analytics, setAnalytics] = useState(null);
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [reportType, setReportType] = useState('daily-consumption');
  const [buildingId, setBuildingId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, bRes] = await Promise.all([
        api.get('/analytics/overview'),
        api.get('/buildings?limit=100'),
      ]);
      setAnalytics(aRes.data.data);
      setBuildings(bRes.data.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const loadPreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await api.get('/reports/preview', {
        params: {
          type: reportType,
          buildingId: buildingId || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        },
      });
      setPreview(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    loadPreview();
  }, [reportType, buildingId, startDate, endDate]);

  const downloadFile = async (format) => {
    try {
      const res = await api.get('/reports/export', {
        params: {
          type: reportType,
          format,
          buildingId: buildingId || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aquagrid-${reportType}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()} report`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Export failed'));
    }
  };

  const m = analytics?.metrics || {};

  return (
    <div>
      <PageHeader
        title="Analytics & Operational Reports"
        description="Organization-wide performance metrics and exportable CSV / PDF reports."
        breadcrumbs={[{ label: 'Analytics & Reports' }]}
      />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAnalytics} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Consumption"
              value={formatVolumeM3(m.totalConsumptionM3)}
              subtitle={`This month: ${formatVolumeM3(m.monthlyConsumptionM3)}`}
              icon={Waves}
              tone="sky"
            />
            <StatCard
              title="Available Reserve"
              value={formatLitres(m.totalAvailableWaterLitres)}
              subtitle={`${m.activeMeters} active meters • ${m.registeredHouseholds} households`}
              icon={Gauge}
              tone="emerald"
            />
            <StatCard
              title="Measurable Wastage (30d)"
              value={m.measurableWastageM3 != null ? formatVolumeM3(m.measurableWastageM3) : 'N/A'}
              subtitle={`${m.activeLeakageAlerts} active alerts • ${m.openComplaints} open complaints`}
              icon={ShieldAlert}
              tone="rose"
            />
            <StatCard
              title="Billing & Outstanding"
              value={formatCurrency(m.totalBilledAmount)}
              subtitle={`Outstanding: ${formatCurrency(m.outstandingBillAmount)} (${m.outstandingBillsCount})`}
              icon={Receipt}
              tone="indigo"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="30-Day Consumption Trend (m³)">
              {!analytics?.dailyTrend?.length ? (
                <EmptyState title="No trend data" description="Record meter readings to generate daily trends." />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.dailyTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="consumptionM3" stroke="#0284c7" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title="Building-wise Usage (m³)">
              {!analytics?.buildingUsage?.length ? (
                <EmptyState title="No building data" description="Link meters to buildings to compare usage." />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.buildingUsage}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="consumptionM3" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          <Card
            title="Report Generator & Export"
            subtitle="Filter real database records and export to CSV or PDF"
            action={
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={() => downloadFile('csv')}>
                  Export CSV
                </Button>
                <Button size="sm" icon={FileText} onClick={() => downloadFile('pdf')}>
                  Export PDF
                </Button>
              </div>
            }
          >
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {REPORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select
                value={buildingId}
                onChange={(e) => setBuildingId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Buildings</option>
                {buildings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {previewLoading ? (
              <LoadingSkeleton rows={4} />
            ) : !preview?.rows?.length ? (
              <EmptyState
                icon={Download}
                title="No report rows"
                description="No database records matched the selected report type and filters."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                    <tr>
                      {preview.columns.map((c) => (
                        <th key={c} className="px-3 py-2.5">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {preview.rows.slice(0, 25).map((row, idx) => (
                      <tr key={idx}>
                        {preview.columns.map((c) => (
                          <td key={c} className="px-3 py-2 text-slate-700 dark:text-slate-300">
                            {row[c] ?? '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};

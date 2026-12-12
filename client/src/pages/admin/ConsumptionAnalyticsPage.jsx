import { BarChart3, Droplets, TrendingDown, TrendingUp } from 'lucide-react';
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
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/States';
import { api, getApiErrorMessage } from '../../services/api';
import { formatVolumeM3 } from '../../utils/formatters';

export const ConsumptionAnalyticsPage = ({ residentMode = false }) => {
  const [data, setData] = useState(null);
  const [buildings, setBuildings] = useState([]);
  const [buildingId, setBuildingId] = useState('');
  const [source, setSource] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/consumption', {
        params: {
          buildingId: buildingId || undefined,
          source: source || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        },
      });
      setData(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [buildingId, source, startDate, endDate]);

  useEffect(() => {
    if (!residentMode) {
      api
        .get('/buildings?limit=100')
        .then((res) => setBuildings(res.data.data || []))
        .catch(() => {});
    }
  }, [residentMode]);

  const s = data?.summary || {};
  const hasSeries = Boolean(data?.dailySeries?.length || data?.monthlySeries?.length);

  return (
    <div>
      <PageHeader
        title={residentMode ? 'My Water Consumption' : 'Water Consumption Monitoring'}
        description="Real-time consumption computed from meter readings (Current − Previous)."
        breadcrumbs={[{ label: residentMode ? 'My Consumption' : 'Consumption' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!residentMode && (
              <select
                value={buildingId}
                onChange={(e) => setBuildingId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Buildings</option>
                {buildings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Sources</option>
              <option value="MANUAL">Manual</option>
              <option value="CSV_IMPORT">CSV Import</option>
              <option value="SIMULATED">Simulated</option>
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Today" value={formatVolumeM3(s.todayM3)} icon={Droplets} tone="sky" />
            <StatCard title="Last 7 Days" value={formatVolumeM3(s.weeklyM3)} icon={BarChart3} tone="cyan" />
            <StatCard
              title="This Month"
              value={formatVolumeM3(s.monthlyM3)}
              subtitle={`Prev Month: ${formatVolumeM3(s.previousMonthM3)}`}
              icon={TrendingUp}
              tone="indigo"
            />
            <StatCard
              title="Avg Daily Usage"
              value={formatVolumeM3(s.avgDailyM3)}
              subtitle={`Peak: ${formatVolumeM3(s.highestDailyM3)} | Low: ${formatVolumeM3(s.lowestDailyM3)}`}
              icon={TrendingDown}
              tone="emerald"
            />
          </div>

          {!hasSeries ? (
            <EmptyState
              title="No consumption readings found"
              description="Record meter readings or adjust your date/source filters to render consumption charts."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Daily Consumption Trend (m³)" subtitle="Actual daily aggregated readings">
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="consumptionM3"
                        name="Consumption (m³)"
                        stroke="#0284c7"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card title="Monthly Consumption (m³)" subtitle="Month-over-month totals">
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="consumptionM3" name="Consumption (m³)" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {!residentMode && data.buildingComparison?.length > 0 && (
                <Card title="Building-wise Usage Comparison (m³)">
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.buildingComparison}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="consumptionM3" name="Consumption (m³)" fill="#0284c7" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              )}

              {!residentMode && data.householdDistribution?.length > 0 && (
                <Card title="Top Household Consumption (m³)">
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.householdDistribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="householdNumber" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="consumptionM3" name="Consumption (m³)" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

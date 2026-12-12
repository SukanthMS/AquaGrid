import { Droplets, Home, Waves, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { SimpleStatCard } from '../../components/common/StatCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate, formatLitres, formatVolumeM3 } from '../../utils/formatters';

export const OrgAdminDashboard = () => {
  const [data, setData] = useState(null);
  const [chartView, setChartView] = useState('daily');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/dashboard');
      setData(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const charts = data?.charts || {};
  const stats = data?.stats || {};

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={
          data?.organization
            ? `${data.organization.name} — Water operations overview`
            : 'Community water operations overview'
        }
      />

      {loading ? (
        <LoadingState rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          {/* 4 Primary Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SimpleStatCard
              title="Total Households"
              value={stats.activeHouseholds ?? 0}
              subtitle={`${stats.activeBuildings ?? 0} active buildings`}
              icon={Home}
              tone="sky"
            />
            <SimpleStatCard
              title="Total Water Consumption"
              value={formatVolumeM3(stats.monthlyConsumptionM3 ?? 0)}
              subtitle={`Today: ${formatVolumeM3(stats.consumptionTodayM3 ?? 0)}`}
              icon={Droplets}
              tone="cyan"
            />
            <SimpleStatCard
              title="Available Tank Water"
              value={formatLitres(stats.availableWaterLitres ?? 0)}
              subtitle={`Capacity: ${formatLitres(stats.totalTankCapacityLitres ?? 0)}`}
              icon={Waves}
              tone="emerald"
            />
            <SimpleStatCard
              title="Active Complaints"
              value={stats.openComplaints ?? 0}
              subtitle={`${stats.activeAlerts ?? 0} leakage alerts`}
              icon={Wrench}
              tone="amber"
            />
          </div>

          {/* Consumption Overview + Tank Status */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card
              title="Water Consumption Overview"
              subtitle={chartView === 'daily' ? 'Last 30 days (m³)' : 'Last 6 months (m³)'}
              className="lg:col-span-2"
              action={
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setChartView('daily')}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      chartView === 'daily'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartView('monthly')}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      chartView === 'monthly'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Monthly
                  </button>
                </div>
              }
            >
              {chartView === 'daily' ? (
                !charts.dailyTrend?.length ? (
                  <EmptyState
                    title="No daily readings yet"
                    description="Record meter readings to view consumption trends."
                  />
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={charts.dailyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="consumptionM3"
                          name="Usage (m³)"
                          stroke="#0284c7"
                          fill="#e0f2fe"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )
              ) : !charts.monthlyTrend?.length ? (
                <EmptyState title="No monthly data yet" description="Monthly totals appear as readings accumulate." />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.monthlyTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="consumptionM3" name="Usage (m³)" fill="#0284c7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card
              title="Tank Status"
              subtitle="Live storage levels"
              action={
                <Link to="/admin/tanks" className="text-xs font-medium text-sky-600 hover:underline">
                  Manage
                </Link>
              }
            >
              {!charts.tankLevels?.length ? (
                <EmptyState title="No tanks configured" description="Add water tanks to monitor storage." />
              ) : (
                <div className="space-y-4">
                  {charts.tankLevels.map((t) => (
                    <div key={t.name}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {t.name}
                        </span>
                        <span className="shrink-0 font-semibold text-sky-600">
                          {t.utilizationPercent}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            t.utilizationPercent <= 20 ? 'bg-rose-500' : 'bg-sky-600'
                          }`}
                          style={{ width: `${Math.min(100, t.utilizationPercent)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatLitres(t.currentLitres)} / {formatLitres(t.capacityLitres)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Pending Requests + Recent Complaints + Recent Activities */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card
              title="Pending Assignment Requests"
              subtitle={`${stats.pendingAssignmentCount ?? 0} awaiting review`}
              action={
                <Link
                  to="/admin/community?tab=requests"
                  className="text-xs font-medium text-sky-600 hover:underline"
                >
                  Review all
                </Link>
              }
            >
              {!data?.pendingAssignmentRequests?.length ? (
                <EmptyState
                  title="No pending requests"
                  description="New resident household requests appear here."
                />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.pendingAssignmentRequests.map((r) => (
                    <div key={r._id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-white">
                          {r.residentUserId?.name || 'Resident'}
                        </p>
                        <p className="truncate text-slate-500">
                          Unit {r.requestedHouseholdNumber}
                          {r.buildingId?.name ? ` • ${r.buildingId.name}` : ''}
                        </p>
                      </div>
                      <StatusBadge value="PENDING" />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Recent Complaints"
              subtitle="Latest reported issues"
              action={
                <Link to="/admin/complaints" className="text-xs font-medium text-sky-600 hover:underline">
                  View all
                </Link>
              }
            >
              {!data?.latestComplaints?.length ? (
                <EmptyState title="No complaints" description="Reported maintenance issues appear here." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.latestComplaints.slice(0, 5).map((c) => (
                    <div key={c._id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-white">
                          {c.locationDescription}
                        </p>
                        <p className="truncate text-slate-500">
                          {c.category.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <StatusBadge value={c.status} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Recent Activities"
              subtitle="Latest community actions"
              action={
                <Link to="/admin/audit-logs" className="text-xs font-medium text-sky-600 hover:underline">
                  Audit log
                </Link>
              }
            >
              {!data?.recentActivities?.length ? (
                <EmptyState title="No recent activities" description="Activity logs will appear here." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recentActivities.slice(0, 5).map((act) => (
                    <div key={act._id} className="py-2.5 text-xs">
                      <p className="truncate font-medium text-slate-900 dark:text-white">
                        {act.summary}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {act.userName} • {formatDate(act.createdAt, true)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

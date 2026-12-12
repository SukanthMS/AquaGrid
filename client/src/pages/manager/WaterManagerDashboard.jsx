import { Droplets, Gauge, ShieldAlert, Waves } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { SimpleStatCard } from '../../components/common/StatCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate, formatLitres } from '../../utils/formatters';

export const WaterManagerDashboard = () => {
  const [data, setData] = useState(null);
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

  const stats = data?.stats || {};
  const utilPct =
    stats.totalTankCapacityLitres > 0
      ? Math.round((stats.availableWaterLitres / stats.totalTankCapacityLitres) * 100)
      : 0;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Water supply levels, active distribution, and leakage alerts."
      />

      {loading ? (
        <LoadingState rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SimpleStatCard
              title="Total Water Supplied"
              value={formatLitres(stats.totalSuppliedLitres ?? 0)}
              subtitle={`${stats.completedDistributions ?? 0} completed distributions`}
              icon={Droplets}
              tone="sky"
            />
            <SimpleStatCard
              title="Current Tank Levels"
              value={`${utilPct}%`}
              subtitle={`${formatLitres(stats.availableWaterLitres ?? 0)} / ${formatLitres(stats.totalTankCapacityLitres ?? 0)}`}
              icon={Waves}
              tone="emerald"
            />
            <SimpleStatCard
              title="Distribution Summary"
              value={`${stats.pendingDistributions ?? 0} Pending`}
              subtitle={`${stats.pendingTankers ?? 0} tanker requests`}
              icon={Gauge}
              tone="cyan"
            />
            <SimpleStatCard
              title="Active Leakage Alerts"
              value={stats.activeAlerts ?? 0}
              subtitle="Requires inspection"
              icon={ShieldAlert}
              tone="rose"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card
              title="Tank Levels"
              action={
                <Link to="/manager/tanks" className="text-xs font-medium text-sky-600 hover:underline">
                  View tanks
                </Link>
              }
            >
              {!data?.tanks?.length ? (
                <EmptyState title="No tanks" description="No active storage tanks configured." />
              ) : (
                <div className="space-y-3.5">
                  {data.tanks.map((t) => (
                    <div key={t._id}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">{t.name}</span>
                        <span className="font-semibold text-sky-600">{t.utilizationPercent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-sky-600" style={{ width: `${Math.min(100, t.utilizationPercent)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Recent Meter Readings"
              action={
                <Link to="/manager/readings" className="text-xs font-medium text-sky-600 hover:underline">
                  Record
                </Link>
              }
            >
              {!data?.recentReadings?.length ? (
                <EmptyState title="No readings yet" description="Recorded meter readings appear here." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recentReadings.map((r) => (
                    <div key={r._id} className="flex items-center justify-between py-2.5 text-xs">
                      <span className="font-medium text-slate-900 dark:text-white">
                        {r.meterId?.meterCode || 'Meter'} — {r.readingValueM3} m³
                      </span>
                      <span className="text-slate-400">{formatDate(r.recordedAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Active Leakage Alerts"
              action={
                <Link to="/manager/alerts" className="text-xs font-medium text-sky-600 hover:underline">
                  Inspect
                </Link>
              }
            >
              {!data?.recentAlerts?.length ? (
                <EmptyState title="No active alerts" description="All meters and tanks are within normal thresholds." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recentAlerts.map((a) => (
                    <div key={a._id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <span className="truncate text-slate-700 dark:text-slate-300">
                        {a.category.replace(/_/g, ' ')}
                      </span>
                      <StatusBadge value={a.severity} />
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

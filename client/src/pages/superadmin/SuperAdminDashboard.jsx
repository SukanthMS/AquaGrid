import { Activity, Building2, CheckCircle2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { SimpleStatCard } from '../../components/common/StatCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';

export const SuperAdminDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/system/overview');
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

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Platform-wide organizations, users, and recent activity."
      />

      {loading ? (
        <LoadingState rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SimpleStatCard
              title="Total Organizations"
              value={data?.stats?.totalOrganizations ?? 0}
              icon={Building2}
              tone="sky"
            />
            <SimpleStatCard
              title="Total Users"
              value={data?.stats?.totalUsers ?? 0}
              subtitle={`${data?.stats?.activeUsers ?? 0} active`}
              icon={Users}
              tone="indigo"
            />
            <SimpleStatCard
              title="Active Organizations"
              value={data?.stats?.activeOrganizations ?? 0}
              icon={CheckCircle2}
              tone="emerald"
            />
            <SimpleStatCard
              title="Platform Activity"
              value={data?.recentActivity?.length ?? 0}
              subtitle="Recent audit events"
              icon={Activity}
              tone="cyan"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Organizations by Type">
              {!data?.orgsByType?.length ? (
                <EmptyState title="No organizations yet" description="Register an organization to get started." />
              ) : (
                <div className="space-y-2.5">
                  {data.orgsByType.map((item) => (
                    <div
                      key={item._id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-2.5 dark:border-slate-800"
                    >
                      <StatusBadge value={item._id} />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Recent Platform Activity">
              {!data?.recentActivity?.length ? (
                <EmptyState title="No recent activity" description="Audit events will appear here." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recentActivity.slice(0, 6).map((log) => (
                    <div key={log._id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {log.summary}
                        </span>
                        <span className="shrink-0 text-slate-400">{formatDate(log.createdAt, true)}</span>
                      </div>
                      <p className="mt-0.5 text-slate-500">{log.userName}</p>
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

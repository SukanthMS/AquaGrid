import { AlertTriangle, CheckCircle2, Clock, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { SimpleStatCard } from '../../components/common/StatCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';

export const MaintenanceDashboard = () => {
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
  const pendingCount = (stats.assignedTasks ?? 0) + (stats.inProgressTasks ?? 0);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Your assigned repair tasks and priority complaints."
      />

      {loading ? (
        <LoadingState rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SimpleStatCard title="Assigned Tasks" value={stats.assignedTasks ?? 0} icon={Wrench} tone="sky" />
            <SimpleStatCard title="Pending Tasks" value={pendingCount} subtitle={`${stats.inProgressTasks ?? 0} in progress`} icon={Clock} tone="amber" />
            <SimpleStatCard title="Completed Tasks" value={stats.completedTasks ?? 0} icon={CheckCircle2} tone="emerald" />
            <SimpleStatCard title="High Priority Complaints" value={stats.highPriorityComplaints ?? 0} icon={AlertTriangle} tone="rose" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="My Assigned Complaints"
              action={
                <Link to="/maintenance/tasks" className="text-xs font-medium text-sky-600 hover:underline">
                  Open tasks
                </Link>
              }
            >
              {!data?.assignedItems?.length ? (
                <EmptyState title="No assigned tasks" description="Assigned repair tasks will appear here." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.assignedItems.map((item) => (
                    <div key={item._id} className="flex items-center justify-between gap-3 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">
                          {item.locationDescription || item.category.replace(/_/g, ' ')}
                        </p>
                        <p className="truncate text-slate-500">{item.description}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge value={item.status} />
                        <span className="text-slate-400">{formatDate(item.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="High Priority Complaints"
              action={
                <Link to="/maintenance/complaints" className="text-xs font-medium text-sky-600 hover:underline">
                  View all
                </Link>
              }
            >
              {!data?.highPriorityItems?.length ? (
                <EmptyState title="No high priority issues" description="All high and critical complaints are resolved." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.highPriorityItems.map((c) => (
                    <div key={c._id} className="flex items-center justify-between gap-3 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">
                          {c.locationDescription}
                        </p>
                        <p className="truncate text-slate-500">{c.category.replace(/_/g, ' ')}</p>
                      </div>
                      <StatusBadge value={c.priority} />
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

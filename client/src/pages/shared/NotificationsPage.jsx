import { Bell, Check, CheckCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useSocket } from '../../contexts/SocketContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';

export const NotificationsPage = () => {
  const { setUnreadCount, refreshNotifications } = useSocket();
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/notifications?limit=50&unreadOnly=${unreadOnly}`);
      setItems(res.data.data.notifications || []);
      setUnreadCount(res.data.data.unreadCount || 0);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [unreadOnly]);

  const markRead = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      refreshNotifications();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Real-time operational alerts, billing updates, and maintenance notices."
        breadcrumbs={[{ label: 'Notifications' }]}
        actions={
          <>
            <Button
              variant={unreadOnly ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setUnreadOnly((v) => !v)}
            >
              {unreadOnly ? 'Showing Unread' : 'Filter Unread'}
            </Button>
            <Button variant="secondary" size="sm" icon={CheckCheck} onClick={markAllRead}>
              Mark All Read
            </Button>
          </>
        }
      />

      <Card>
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !items.length ? (
          <EmptyState
            icon={Bell}
            title="No notifications"
            description="You are all caught up. Real-time system notifications will appear here."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((n) => (
              <div
                key={n._id}
                className={`flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center ${
                  n.isRead ? 'opacity-70' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {n.title}
                    </span>
                    <StatusBadge value={n.severity === 'CRITICAL' ? 'CRITICAL' : n.severity === 'WARNING' ? 'MEDIUM' : 'APPROVED'} label={n.severity} />
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-sky-500" title="Unread" />
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
                  <p className="mt-1 text-xs text-slate-400">{formatDate(n.createdAt, true)}</p>
                </div>
                {!n.isRead && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Check}
                    onClick={() => markRead(n._id)}
                  >
                    Mark Read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

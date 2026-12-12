import { AlertTriangle, CheckCircle2, Clock, Plus, Waves } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField, SelectField, TextareaField } from '../../components/common/FormFields';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { EmptyState, LoadingSkeleton } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate, formatLitres } from '../../utils/formatters';

export const ShortagePage = () => {
  const { toast } = useToast();
  const [forecast, setForecast] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [severity, setSeverity] = useState('MEDIUM');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/shortages');
      setForecast(res.data.data.forecast);
      setIncidents(res.data.data.incidents || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/shortages', { title, announcement, severity, notifyResidents: true });
      toast.success('Shortage advisory published and residents notified');
      setModalOpen(false);
      setTitle('');
      setAnnouncement('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const resolveIncident = async (id) => {
    try {
      await api.put(`/shortages/${id}`, { status: 'RESOLVED', resolutionNotes: 'Supply restored' });
      toast.success('Shortage incident resolved');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Water Shortage Management"
        description="Evaluate remaining supply capacity and publish community shortage advisories."
        breadcrumbs={[{ label: 'Water Shortage' }]}
        actions={
          <Button icon={Plus} onClick={() => setModalOpen(true)}>
            Publish Shortage Notice
          </Button>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Available Water"
              value={formatLitres(forecast?.totalAvailableLitres || 0)}
              subtitle={`${forecast?.utilizationPercent || 0}% of total capacity`}
              icon={Waves}
              tone="sky"
            />
            <StatCard
              title="Avg Daily Demand"
              value={
                forecast?.avgDailyLitres != null
                  ? formatLitres(forecast.avgDailyLitres)
                  : 'Unavailable'
              }
              icon={AlertTriangle}
              tone="amber"
            />
            <StatCard
              title="Est. Supply Remaining"
              value={
                forecast?.estimatedDaysRemaining != null
                  ? `${forecast.estimatedDaysRemaining} days`
                  : 'Unavailable'
              }
              subtitle={forecast?.forecastNote}
              icon={Clock}
              tone="indigo"
            />
            <StatCard
              title="Low-Level Tanks"
              value={forecast?.lowTanksCount ?? 0}
              icon={AlertTriangle}
              tone="rose"
            />
          </div>

          <Card title="Shortage Incidents & Announcements" subtitle="Community advisories and historical logs">
            {!incidents.length ? (
              <EmptyState
                title="No shortage incidents"
                description="Active or resolved water shortage advisories will appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {incidents.map((inc) => (
                  <div key={inc._id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-400">{inc.incidentCode}</span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {inc.title}
                        </span>
                        <StatusBadge value={inc.severity} />
                        <StatusBadge value={inc.status} />
                      </div>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{inc.announcement}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Issued {formatDate(inc.startedAt, true)} • Reserve at issue:{' '}
                        {formatLitres(inc.availableLitresAtTime)}
                      </p>
                    </div>
                    {inc.status !== 'RESOLVED' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={CheckCircle2}
                        onClick={() => resolveIncident(inc._id)}
                      >
                        Mark Resolved
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Publish Shortage Notice">
        <form onSubmit={onCreate} className="space-y-4">
          <InputField
            label="Advisory Title"
            placeholder="Scheduled Maintenance / Low Reservoir Level"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <SelectField
            label="Severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            options={[
              { value: 'LOW', label: 'Low' },
              { value: 'MEDIUM', label: 'Medium' },
              { value: 'HIGH', label: 'High' },
              { value: 'CRITICAL', label: 'Critical' },
            ]}
          />
          <TextareaField
            label="Announcement Message (Sent to Residents)"
            rows={4}
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Publish Notice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

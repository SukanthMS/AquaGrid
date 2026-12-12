import { Gauge, Home } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate, formatVolumeM3 } from '../../utils/formatters';

export const ResidentHouseholdPage = () => {
  const [household, setHousehold] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/households');
      setHousehold(res.data.data?.[0] || null);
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
        title="My Household"
        description="Unit profile, assigned water meter, and cumulative consumption."
        breadcrumbs={[{ label: 'Resident', to: '/resident' }, { label: 'My Household' }]}
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !household ? (
        <EmptyState
          icon={Home}
          title="Household not assigned yet"
          description="Your account has been created, but no household unit is assigned yet. Submit an assignment request from your Resident Dashboard or contact your administrator."
          action={
            <Link
              to="/resident"
              className="inline-flex items-center rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700"
            >
              Go to Onboarding & Request Assignment
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title={`Unit ${household.householdNumber}`} subtitle={household.buildingId?.name}>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Building</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{household.buildingId?.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Floor</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{household.floor}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Occupants</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{household.occupantsCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Connection Type</dt>
                <dd><StatusBadge value={household.connectionType} /></dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Total Recorded Usage</dt>
                <dd className="font-semibold text-sky-600">{formatVolumeM3(household.totalConsumptionM3)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Status</dt>
                <dd><StatusBadge value={household.status} /></dd>
              </div>
            </dl>
          </Card>

          <Card title="Assigned Water Meter" subtitle="Primary meter linked to your unit">
            {!household.meter ? (
              <EmptyState icon={Gauge} title="No meter linked" description="No active meter assigned to this unit yet." />
            ) : (
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Meter Code</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-white">{household.meter.meterCode}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Current Reading</dt>
                  <dd className="font-semibold text-sky-600">{formatVolumeM3(household.meter.currentReadingM3)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Status</dt>
                  <dd><StatusBadge value={household.meter.status} /></dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Registered</dt>
                  <dd>{formatDate(household.createdAt)}</dd>
                </div>
              </dl>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};

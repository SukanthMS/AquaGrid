import { CheckCircle2, ClipboardCheck, Droplets, Home, Receipt, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField, SelectField, TextareaField } from '../../components/common/FormFields';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { SimpleStatCard } from '../../components/common/StatCard';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatCurrency, formatDate, formatVolumeM3 } from '../../utils/formatters';

export const ResidentDashboard = () => {
  const { refreshUser } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [requestOpen, setRequestOpen] = useState(false);
  const [buildingId, setBuildingId] = useState('');
  const [requestedFloor, setRequestedFloor] = useState('');
  const [requestedHouseholdNumber, setRequestedHouseholdNumber] = useState('');
  const [occupantsCount, setOccupantsCount] = useState(2);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
    api
      .get('/buildings?limit=100')
      .then((res) => setBuildings(res.data.data || []))
      .catch(() => {});
  }, []);

  const onSubmitRequest = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/households/assignment-requests', {
        buildingId: buildingId || null,
        requestedFloor,
        requestedHouseholdNumber,
        occupantsCount: Number(occupantsCount),
        notes,
      });
      toast.success('Household assignment request submitted');
      setRequestOpen(false);
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const isAssigned = data?.assignmentStatus === 'ASSIGNED' && Boolean(data?.household);
  const pendingReq = data?.pendingAssignmentRequest;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={
          isAssigned
            ? `Unit ${data.household.householdNumber} • ${data.household.buildingId?.name || ''}`
            : `${data?.organization?.name || 'AquaGrid'} — Account Onboarding`
        }
      />

      {loading ? (
        <LoadingState rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !isAssigned ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-sky-200/80 bg-white p-6 shadow-2xs dark:border-sky-900/50 dark:bg-slate-900">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      Your account has been successfully created!
                    </h2>
                    <StatusBadge
                      value={data?.assignmentStatus === 'PENDING_APPROVAL' ? 'PENDING' : 'INACTIVE'}
                      label={
                        data?.assignmentStatus === 'PENDING_APPROVAL'
                          ? 'Pending Approval'
                          : 'Unassigned'
                      }
                    />
                  </div>
                  <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                    Your household has not yet been assigned. Please contact your organization
                    administrator or submit a household assignment request.
                  </p>

                  {pendingReq && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                      <p className="font-semibold">
                        Pending Request: Unit {pendingReq.requestedHouseholdNumber}
                      </p>
                      <p className="mt-1">
                        {pendingReq.buildingId?.name || 'Building not specified'}
                        {pendingReq.requestedFloor ? ` • ${pendingReq.requestedFloor}` : ''} •{' '}
                        {pendingReq.occupantsCount} occupants
                      </p>
                    </div>
                  )}

                  {!pendingReq && data?.lastRejectedRequest && (
                    <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                      <p className="font-semibold">Previous Request Declined</p>
                      <p className="mt-1">{data.lastRejectedRequest.rejectionReason}</p>
                    </div>
                  )}
                </div>
              </div>

              {!pendingReq && (
                <Button
                  icon={ClipboardCheck}
                  onClick={() => setRequestOpen(true)}
                  className="shrink-0"
                >
                  Request Household Assignment
                </Button>
              )}
            </div>
          </div>

          <Card title="Water Shortage Notices" subtitle="Community supply advisories">
            {!data?.shortageNotices?.length ? (
              <EmptyState
                title="No active shortage notices"
                description="Community water supply is operating normally."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.shortageNotices.map((s) => (
                  <div key={s._id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">{s.title}</span>
                      <StatusBadge value={s.severity} />
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{s.announcement}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 4 Primary Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SimpleStatCard
              title="Current Month Water Usage"
              value={formatVolumeM3(data?.stats?.currentMonthUsageM3 ?? 0)}
              subtitle={`Previous month: ${formatVolumeM3(data?.stats?.previousMonthUsageM3 ?? 0)}`}
              icon={Droplets}
              tone="sky"
            />
            <SimpleStatCard
              title="Current Water Bill"
              value={
                data?.latestBill ? formatCurrency(data.latestBill.totalAmount) : 'No bill yet'
              }
              subtitle={
                data?.latestBill
                  ? `Period ${data.latestBill.billingPeriod} • Due ${formatDate(data.latestBill.dueDate)}`
                  : 'No bill generated for this period'
              }
              icon={Receipt}
              tone="indigo"
            />
            <SimpleStatCard
              title="Payment Status"
              value={data?.latestBill ? data.latestBill.paymentStatus.replace(/_/g, ' ') : 'Up to date'}
              subtitle={
                data?.latestBill
                  ? `Paid ${formatCurrency(data.latestBill.amountPaid)}`
                  : 'No pending dues'
              }
              icon={ShieldCheck}
              tone={data?.latestBill?.paymentStatus === 'PAID' ? 'emerald' : 'amber'}
            />
            <SimpleStatCard
              title="Household Information"
              value={data.household.householdNumber}
              subtitle={`${data.household.buildingId?.name || ''} • ${data.household.floor} • ${data.household.occupantsCount} occupants`}
              icon={Home}
              tone="emerald"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Monthly Water Usage"
              subtitle="Last 6 months (m³)"
              action={
                <Link to="/resident/consumption" className="text-xs font-medium text-sky-600 hover:underline">
                  Full history
                </Link>
              }
            >
              {!data?.monthlySeries?.length ? (
                <EmptyState
                  title="No consumption history yet"
                  description="Monthly water usage appears once meter readings are recorded."
                />
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.monthlySeries}>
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

            <Card title="Recent Meter Readings" subtitle={data.meter ? `Meter ${data.meter.meterCode}` : 'Linked meter'}>
              {!data?.recentReadings?.length ? (
                <EmptyState title="No readings yet" description="Meter readings for your unit will appear here." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recentReadings.map((r) => (
                    <div key={r._id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {r.previousReadingM3} → {r.readingValueM3} m³
                        </p>
                        <p className="text-slate-500">Usage: {r.consumptionM3 ?? 0} m³</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge value={r.source} />
                        <span className="text-slate-400">{formatDate(r.recordedAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Active Complaints"
              subtitle={`${data?.stats?.activeComplaints ?? 0} open request(s)`}
              action={
                <Link to="/resident/complaints" className="text-xs font-medium text-sky-600 hover:underline">
                  Report issue
                </Link>
              }
            >
              {!data?.activeComplaintsList?.length ? (
                <EmptyState title="No active complaints" description="You have no open maintenance complaints." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.activeComplaintsList.map((c) => (
                    <div key={c._id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-white">
                          {c.locationDescription}
                        </p>
                        <p className="text-slate-500">{c.category.replace(/_/g, ' ')}</p>
                      </div>
                      <StatusBadge value={c.status} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Water Shortage Notices" subtitle="Community supply advisories">
              {!data?.shortageNotices?.length ? (
                <EmptyState
                  title="No active shortage notices"
                  description="Community water supply is operating normally."
                />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.shortageNotices.map((s) => (
                    <div key={s._id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white">{s.title}</span>
                        <StatusBadge value={s.severity} />
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{s.announcement}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      <Modal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Request Household Assignment"
        subtitle="Submit your unit details for verification by your administrator."
      >
        <form onSubmit={onSubmitRequest} className="space-y-4">
          <SelectField
            label="Building"
            placeholder="Select building (optional)"
            value={buildingId}
            onChange={(e) => setBuildingId(e.target.value)}
            options={buildings.map((b) => ({ value: b._id, label: `${b.name} (${b.code})` }))}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Floor"
              placeholder="Floor 2"
              value={requestedFloor}
              onChange={(e) => setRequestedFloor(e.target.value)}
            />
            <InputField
              label="Household / Unit Number"
              placeholder="CDR-202"
              value={requestedHouseholdNumber}
              onChange={(e) => setRequestedHouseholdNumber(e.target.value)}
              required
            />
          </div>
          <InputField
            label="Number of Occupants"
            type="number"
            min="1"
            max="100"
            value={occupantsCount}
            onChange={(e) => setOccupantsCount(e.target.value)}
            required
          />
          <TextareaField
            label="Notes (Optional)"
            placeholder="Additional details..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRequestOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

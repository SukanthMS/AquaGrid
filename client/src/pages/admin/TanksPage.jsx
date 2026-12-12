import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDownToLine, ArrowUpFromLine, History, Plus, Waves } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField, SelectField } from '../../components/common/FormFields';
import { Drawer, Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { EmptyState, LoadingSkeleton } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { ROLES, TANK_TYPES } from '../../utils/constants';
import { formatDate, formatLitres } from '../../utils/formatters';

const tankSchema = z.object({
  tankCode: z.string().min(2, 'Tank ID is required'),
  name: z.string().min(2, 'Tank name is required'),
  buildingId: z.string().optional(),
  tankType: z.enum(TANK_TYPES.map((t) => t.value)),
  capacityLitres: z.coerce.number().min(100),
  currentQuantityLitres: z.coerce.number().min(0),
  minThresholdLitres: z.coerce.number().min(0),
  maxThresholdLitres: z.coerce.number().min(1),
});

export const TanksPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tanks, setTanks] = useState([]);
  const [summary, setSummary] = useState({});
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustType, setAdjustType] = useState('INFLOW');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [historyData, setHistoryData] = useState(null);

  const isOrgAdmin = user?.role === ROLES.ORG_ADMIN;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(tankSchema),
    defaultValues: { tankType: 'UNDERGROUND', currentQuantityLitres: 0 },
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/tanks?limit=50');
      setTanks(res.data.data.tanks || []);
      setSummary(res.data.data.summary || {});
    } catch (err) {
      toast.error(getApiErrorMessage(err));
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

  const onCreate = async (values) => {
    try {
      await api.post('/tanks', {
        ...values,
        tankCode: values.tankCode.toUpperCase(),
        buildingId: values.buildingId || null,
      });
      toast.success('Water tank created');
      setCreateOpen(false);
      reset();
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onAdjust = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/tanks/${adjustTarget._id}/adjust`, {
        changeType: adjustType,
        quantityLitres: Number(adjustQty),
        notes: adjustNotes,
      });
      toast.success('Tank level updated');
      setAdjustTarget(null);
      setAdjustQty('');
      setAdjustNotes('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const openHistory = async (tank) => {
    try {
      const res = await api.get(`/tanks/${tank._id}/history`);
      setHistoryData(res.data.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Water Tanks & Reservoirs"
        description="Monitor storage capacity, atomic inflow/outflow updates, and low-water thresholds."
        breadcrumbs={[{ label: 'Water Tanks' }]}
        actions={
          isOrgAdmin && (
            <Button icon={Plus} onClick={() => setCreateOpen(true)}>
              Add Tank
            </Button>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Capacity" value={formatLitres(summary.totalCapacityLitres || 0)} icon={Waves} tone="sky" />
        <StatCard
          title="Available Water"
          value={formatLitres(summary.totalAvailableLitres || 0)}
          subtitle={`${summary.overallUtilizationPercent || 0}% utilization`}
          icon={ArrowDownToLine}
          tone="emerald"
        />
        <StatCard title="Low-Water Tanks" value={summary.lowTanks || 0} icon={ArrowUpFromLine} tone="rose" />
        <StatCard title="Overflow Risk Tanks" value={summary.overflowRiskTanks || 0} icon={Waves} tone="amber" />
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : !tanks.length ? (
        <EmptyState
          icon={Waves}
          title="No storage tanks configured"
          description="Register underground, overhead, or emergency tanks to track water availability."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {tanks.map((t) => {
            const pct = t.utilizationPercent || 0;
            const isLow = t.currentQuantityLitres <= t.minThresholdLitres;
            const isHigh = t.currentQuantityLitres >= t.maxThresholdLitres;
            return (
              <Card
                key={t._id}
                title={t.name}
                subtitle={`${t.tankCode} • ${t.buildingId?.name || 'Central Facility'}`}
                action={<StatusBadge value={t.tankType} />}
              >
                <div className="space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatLitres(t.currentQuantityLitres)} / {formatLitres(t.capacityLitres)}
                      </span>
                      <span
                        className={`font-bold ${
                          isLow ? 'text-rose-600' : isHigh ? 'text-amber-600' : 'text-sky-600'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full transition-all ${
                          isLow ? 'bg-rose-500' : isHigh ? 'bg-amber-500' : 'bg-sky-600'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="mt-2 flex justify-between text-[11px] text-slate-500">
                      <span>Min: {formatLitres(t.minThresholdLitres)}</span>
                      <span>Max: {formatLitres(t.maxThresholdLitres)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={ArrowDownToLine}
                      onClick={() => {
                        setAdjustTarget(t);
                        setAdjustType('INFLOW');
                      }}
                    >
                      Inflow
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={ArrowUpFromLine}
                      onClick={() => {
                        setAdjustTarget(t);
                        setAdjustType('OUTFLOW');
                      }}
                    >
                      Outflow
                    </Button>
                    <Button size="sm" variant="ghost" icon={History} onClick={() => openHistory(t)}>
                      History
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Water Storage Tank" size="lg">
        <form onSubmit={handleSubmit(onCreate)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField label="Tank ID / Code" placeholder="TNK-UG01" error={errors.tankCode?.message} {...register('tankCode')} />
            <InputField label="Tank Name" placeholder="Main Underground Sump" error={errors.name?.message} {...register('name')} />
            <SelectField label="Tank Type" options={TANK_TYPES} {...register('tankType')} />
            <SelectField
              label="Building (Optional)"
              placeholder="Central / Shared"
              options={buildings.map((b) => ({ value: b._id, label: b.name }))}
              {...register('buildingId')}
            />
            <InputField label="Total Capacity (Litres)" type="number" error={errors.capacityLitres?.message} {...register('capacityLitres')} />
            <InputField label="Current Quantity (Litres)" type="number" error={errors.currentQuantityLitres?.message} {...register('currentQuantityLitres')} />
            <InputField label="Minimum Alert Threshold (L)" type="number" error={errors.minThresholdLitres?.message} {...register('minThresholdLitres')} />
            <InputField label="Maximum Overflow Threshold (L)" type="number" error={errors.maxThresholdLitres?.message} {...register('maxThresholdLitres')} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Create Tank
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Update ${adjustTarget?.name || ''}`}
        subtitle={`Current stored water: ${formatLitres(adjustTarget?.currentQuantityLitres || 0)}`}
      >
        <form onSubmit={onAdjust} className="space-y-4">
          <SelectField
            label="Operation"
            value={adjustType}
            onChange={(e) => setAdjustType(e.target.value)}
            options={[
              { value: 'INFLOW', label: 'Record Water Inflow (+)' },
              { value: 'OUTFLOW', label: 'Record Water Outflow (-)' },
              { value: 'MANUAL_SET', label: 'Set Exact Level' },
            ]}
          />
          <InputField
            label="Quantity (Litres)"
            type="number"
            min="0"
            value={adjustQty}
            onChange={(e) => setAdjustQty(e.target.value)}
            required
          />
          <InputField
            label="Notes"
            placeholder="Municipal supply / Pump transfer / Manual dipstick check"
            value={adjustNotes}
            onChange={(e) => setAdjustNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Apply Update</Button>
          </div>
        </form>
      </Modal>

      <Drawer
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={`Tank History: ${historyData?.tank?.name || ''}`}
      >
        <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
          {!historyData?.history?.length ? (
            <p className="text-slate-400">No tank level updates recorded yet.</p>
          ) : (
            historyData.history.map((h) => (
              <div key={h._id} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {h.changeType} ({h.deltaLitres >= 0 ? `+${h.deltaLitres}` : h.deltaLitres} L)
                  </span>
                  <StatusBadge value={h.source} />
                </div>
                <p className="mt-0.5 text-slate-500">
                  {formatLitres(h.previousQuantityLitres)} → {formatLitres(h.newQuantityLitres)}
                </p>
                {h.notes && <p className="mt-0.5 text-slate-400">{h.notes}</p>}
                <p className="mt-0.5 text-slate-400">{formatDate(h.recordedAt, true)}</p>
              </div>
            ))
          )}
        </div>
      </Drawer>
    </div>
  );
};

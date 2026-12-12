import { Cpu, Pause, Play, RefreshCw, Trash2, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField } from '../../components/common/FormFields';
import { ConfirmDialog } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { LoadingSkeleton } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';

export const SimulationEnginePage = () => {
  const { toast } = useToast();
  const [config, setConfig] = useState(null);
  const [counts, setCounts] = useState({ simulatedMeterReadings: 0, simulatedTankReadings: 0 });
  const [loading, setLoading] = useState(true);
  const [intervalSeconds, setIntervalSeconds] = useState(30);
  const [abnormalProb, setAbnormalProb] = useState(0.15);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/simulation');
      const cfg = res.data.data.config;
      setConfig(cfg);
      setCounts(res.data.data.counts);
      setIntervalSeconds(cfg.intervalSeconds ?? 30);
      setAbnormalProb(cfg.abnormalScenarioProbability ?? 0.15);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateConfig = async (patch) => {
    try {
      const res = await api.put('/simulation', patch);
      setConfig(res.data.data);
      toast.success('Simulation configuration updated');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const runTick = async (forceAbnormal = false) => {
    try {
      const res = await api.post('/simulation/tick', { forceAbnormal });
      toast.success(
        `Generated ${res.data.data?.meterReadingsCreated || 0} meter & ${res.data.data?.tankReadingsCreated || 0} tank simulated readings`
      );
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onClearSimulated = async () => {
    setClearing(true);
    try {
      const res = await api.delete('/simulation/records');
      toast.success(res.data.message);
      setConfirmClear(false);
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setClearing(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Software Simulation Engine"
        description="Optional synthetic telemetry engine. Disabled by default; every simulated record is tagged source = SIMULATED."
        breadcrumbs={[{ label: 'Simulation Engine' }]}
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <strong>Data Integrity Notice:</strong> Simulated readings are strictly marked with{' '}
            <code>source = SIMULATED</code>, never overwrite manual or CSV readings, and can be
            purged independently at any time.
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Engine State"
              value={
                !config?.enabled ? 'DISABLED' : config?.paused ? 'PAUSED' : 'RUNNING'
              }
              subtitle={`Interval: ${config?.intervalSeconds || 30}s`}
              icon={Cpu}
              tone={config?.enabled && !config?.paused ? 'emerald' : 'sky'}
            />
            <StatCard
              title="Simulated Meter Readings"
              value={counts.simulatedMeterReadings}
              icon={RefreshCw}
              tone="indigo"
            />
            <StatCard
              title="Simulated Tank Readings"
              value={counts.simulatedTankReadings}
              icon={Zap}
              tone="cyan"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Simulation Controls"
              action={
                <StatusBadge
                  value={config?.enabled ? (config?.paused ? 'PENDING' : 'ACTIVE') : 'INACTIVE'}
                  label={!config?.enabled ? 'Disabled' : config?.paused ? 'Paused' : 'Active'}
                />
              }
            >
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={config?.enabled ? 'danger' : 'primary'}
                    onClick={() => updateConfig({ enabled: !config?.enabled, paused: false })}
                  >
                    {config?.enabled ? 'Disable Simulation' : 'Enable Simulation'}
                  </Button>

                  {config?.enabled && (
                    <Button
                      variant="secondary"
                      icon={config?.paused ? Play : Pause}
                      onClick={() => updateConfig({ paused: !config?.paused })}
                    >
                      {config?.paused ? 'Resume' : 'Pause'}
                    </Button>
                  )}

                  <Button
                    variant="secondary"
                    icon={Trash2}
                    onClick={() => setConfirmClear(true)}
                  >
                    Delete Simulated Data
                  </Button>
                </div>

                {config?.enabled && (
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <Button size="sm" variant="outline" icon={Play} onClick={() => runTick(false)}>
                      Run Single Normal Cycle
                    </Button>
                    <Button size="sm" variant="outline" icon={Zap} onClick={() => runTick(true)}>
                      Simulate Abnormal Spike Scenario
                    </Button>
                  </div>
                )}
              </div>
            </Card>

            <Card title="Interval & Anomaly Configuration">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateConfig({
                    intervalSeconds: Number(intervalSeconds),
                    abnormalScenarioProbability: Number(abnormalProb),
                  });
                }}
                className="space-y-4"
              >
                <InputField
                  label="Simulation Interval (Seconds, min 5)"
                  type="number"
                  min="5"
                  max="3600"
                  value={intervalSeconds}
                  onChange={(e) => setIntervalSeconds(e.target.value)}
                />
                <InputField
                  label="Abnormal Consumption Probability (0.0 to 1.0)"
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  value={abnormalProb}
                  onChange={(e) => setAbnormalProb(e.target.value)}
                />
                <Button type="submit">Save Configuration</Button>
              </form>
            </Card>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={onClearSimulated}
        loading={clearing}
        title="Delete Simulated Records"
        message="This will permanently remove all meter readings and tank readings marked source=SIMULATED. Actual manual and CSV readings will remain untouched."
        confirmText="Delete Simulated Data"
      />
    </div>
  );
};

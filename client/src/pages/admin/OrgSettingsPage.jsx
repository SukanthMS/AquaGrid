import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField } from '../../components/common/FormFields';
import { PageHeader } from '../../components/common/PageHeader';
import { LoadingSkeleton } from '../../components/common/States';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';

export const OrgSettingsPage = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    contactEmail: '',
    contactNumber: '',
    lat: '',
    lng: '',
    suddenSpikeMultiplier: 2,
    nightUsageRatioThreshold: 0.4,
    buildingImbalancePercent: 15,
    unexpectedTankDropPercent: 12,
  });

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/organizations/mine');
        const o = res.data.data;
        setForm({
          name: o.name || '',
          address: o.address || '',
          city: o.city || '',
          state: o.state || '',
          postalCode: o.postalCode || '',
          contactEmail: o.contactEmail || '',
          contactNumber: o.contactNumber || '',
          lat: o.location?.lat ?? '',
          lng: o.location?.lng ?? '',
          suddenSpikeMultiplier: o.settings?.anomalyThresholds?.suddenSpikeMultiplier ?? 2,
          nightUsageRatioThreshold: o.settings?.anomalyThresholds?.nightUsageRatioThreshold ?? 0.4,
          buildingImbalancePercent: o.settings?.anomalyThresholds?.buildingImbalancePercent ?? 15,
          unexpectedTankDropPercent: o.settings?.anomalyThresholds?.unexpectedTankDropPercent ?? 12,
        });
      } catch (err) {
        toast.error(getApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/organizations/mine', {
        name: form.name,
        address: form.address,
        city: form.city,
        state: form.state,
        postalCode: form.postalCode,
        contactEmail: form.contactEmail,
        contactNumber: form.contactNumber,
        location: {
          lat: form.lat === '' ? null : Number(form.lat),
          lng: form.lng === '' ? null : Number(form.lng),
        },
        settings: {
          anomalyThresholds: {
            suddenSpikeMultiplier: Number(form.suddenSpikeMultiplier),
            nightUsageRatioThreshold: Number(form.nightUsageRatioThreshold),
            buildingImbalancePercent: Number(form.buildingImbalancePercent),
            unexpectedTankDropPercent: Number(form.unexpectedTankDropPercent),
          },
        },
      });
      toast.success('Organization settings saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setField = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div>
      <PageHeader
        title="Organization Settings"
        description="Manage organization profile, coordinates, and water anomaly thresholds."
        breadcrumbs={[{ label: 'Settings' }]}
      />

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <form onSubmit={onSubmit} className="space-y-6">
          <Card title="Organization Profile">
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label="Name" value={form.name} onChange={setField('name')} required />
              <InputField label="Contact Email" type="email" value={form.contactEmail} onChange={setField('contactEmail')} required />
              <InputField label="Contact Number" value={form.contactNumber} onChange={setField('contactNumber')} required />
              <InputField label="Address" value={form.address} onChange={setField('address')} required />
              <InputField label="City" value={form.city} onChange={setField('city')} required />
              <InputField label="State" value={form.state} onChange={setField('state')} required />
              <InputField label="Postal Code" value={form.postalCode} onChange={setField('postalCode')} required />
              <div className="grid grid-cols-2 gap-3">
                <InputField label="Latitude (optional)" type="number" step="any" value={form.lat} onChange={setField('lat')} />
                <InputField label="Longitude (optional)" type="number" step="any" value={form.lng} onChange={setField('lng')} />
              </div>
            </div>
          </Card>

          <Card title="Anomaly Detection Thresholds" subtitle="Statistical thresholds used by the software leakage detection engine">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <InputField
                label="Sudden Spike Multiplier (x avg)"
                type="number"
                step="0.1"
                min="1.1"
                value={form.suddenSpikeMultiplier}
                onChange={setField('suddenSpikeMultiplier')}
              />
              <InputField
                label="Night Usage Ratio (0-1)"
                type="number"
                step="0.05"
                min="0.05"
                max="0.95"
                value={form.nightUsageRatioThreshold}
                onChange={setField('nightUsageRatioThreshold')}
              />
              <InputField
                label="Building Imbalance (%)"
                type="number"
                min="1"
                max="80"
                value={form.buildingImbalancePercent}
                onChange={setField('buildingImbalancePercent')}
              />
              <InputField
                label="Unexpected Tank Drop (%)"
                type="number"
                min="1"
                max="80"
                value={form.unexpectedTankDropPercent}
                onChange={setField('unexpectedTankDropPercent')}
              />
            </div>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" icon={Save} loading={saving}>
              Save Settings
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};

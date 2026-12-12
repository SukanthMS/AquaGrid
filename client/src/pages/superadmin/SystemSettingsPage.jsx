import { Plus, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField } from '../../components/common/FormFields';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState, LoadingSkeleton } from '../../components/common/States';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';

export const SystemSettingsPage = () => {
  const { toast } = useToast();
  const [settings, setSettings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [description, setDescription] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/system/settings');
      setSettings(res.data.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onSave = async (e) => {
    e.preventDefault();
    if (!key.trim()) return;
    try {
      let parsedValue = value;
      try {
        parsedValue = JSON.parse(value);
      } catch {
        // store as string
      }
      await api.put('/system/settings', { key: key.trim(), value: parsedValue, description });
      toast.success('System setting saved');
      setKey('');
      setValue('');
      setDescription('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="System Settings"
        description="Configure platform-wide operational defaults and governance policies."
        breadcrumbs={[{ label: 'Super Admin', to: '/super-admin' }, { label: 'System Settings' }]}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Add / Update Setting" className="lg:col-span-1">
          <form onSubmit={onSave} className="space-y-4">
            <InputField
              label="Setting Key"
              placeholder="e.g. default_tariff_rate_per_m3"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              required
            />
            <InputField
              label="Value (String, Number, or JSON)"
              placeholder="e.g. 45"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
            <InputField
              label="Description"
              placeholder="Optional description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <Button type="submit" icon={Plus} className="w-full">
              Save Setting
            </Button>
          </form>
        </Card>

        <Card title="Active Platform Settings" className="lg:col-span-2">
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : !settings.length ? (
            <EmptyState
              title="No custom system settings yet"
              description="Use the form to store platform-wide defaults."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {settings.map((s) => (
                <div key={s._id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {s.key}
                    </p>
                    {s.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{s.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <code className="rounded bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">
                      {JSON.stringify(s.value)}
                    </code>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Save}
                      onClick={() => {
                        setKey(s.key);
                        setValue(typeof s.value === 'string' ? s.value : JSON.stringify(s.value));
                        setDescription(s.description || '');
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

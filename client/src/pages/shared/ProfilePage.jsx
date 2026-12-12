import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField } from '../../components/common/FormFields';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { ROLE_LABELS } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';

const profileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Include uppercase letter')
    .regex(/[a-z]/, 'Include lowercase letter')
    .regex(/[0-9]/, 'Include number'),
});

export const ProfilePage = () => {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user?.name || '', phone: user?.phone || '' },
  });

  const passwordForm = useForm({ resolver: zodResolver(passwordSchema) });

  const onSaveProfile = async (values) => {
    try {
      await api.put('/auth/profile', values);
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onChangePassword = async (values) => {
    try {
      await api.put('/auth/change-password', values);
      passwordForm.reset();
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="My Profile"
        description="Manage your account details and security credentials."
        breadcrumbs={[{ label: 'Profile' }]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Account Details" subtitle="Personal identity and role membership">
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3.5 text-xs dark:bg-slate-800/50">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Role:</span>{' '}
              <strong className="text-slate-900 dark:text-white">
                {ROLE_LABELS[user?.role] || user?.role}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Status:</span>{' '}
              <StatusBadge value={user?.status} />
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Last Login:</span>{' '}
              <span className="text-slate-800 dark:text-slate-200">
                {formatDate(user?.lastLoginAt, true)}
              </span>
            </div>
          </div>

          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
            <InputField label="Email Address" value={user?.email || ''} disabled />
            <InputField
              label="Full Name"
              error={profileForm.formState.errors.name?.message}
              {...profileForm.register('name')}
            />
            <InputField
              label="Phone Number"
              error={profileForm.formState.errors.phone?.message}
              {...profileForm.register('phone')}
            />
            <Button type="submit" icon={Save} loading={profileForm.formState.isSubmitting}>
              Save Profile
            </Button>
          </form>
        </Card>

        <Card title="Change Password" subtitle="Update your password regularly to keep your account secure">
          <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="space-y-4">
            <InputField
              label="Current Password"
              type="password"
              error={passwordForm.formState.errors.currentPassword?.message}
              {...passwordForm.register('currentPassword')}
            />
            <InputField
              label="New Password"
              type="password"
              hint="Minimum 8 characters with uppercase, lowercase, and a number."
              error={passwordForm.formState.errors.newPassword?.message}
              {...passwordForm.register('newPassword')}
            />
            <Button type="submit" icon={KeyRound} loading={passwordForm.formState.isSubmitting}>
              Update Password
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};

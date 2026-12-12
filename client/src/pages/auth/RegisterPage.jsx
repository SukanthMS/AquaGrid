import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/FormFields';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getApiErrorMessage } from '../../services/api';
import { ROLE_HOME_PATHS } from '../../utils/constants';

const schema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().min(1, 'Email address is required').email('Enter a valid email address'),
  phone: z.string().trim().max(30).optional().default(''),
  organizationCode: z.string().trim().min(2, 'Organization code is required (e.g., GVRC)').max(24),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[a-z]/, 'Include at least one lowercase letter')
    .regex(/[0-9]/, 'Include at least one number'),
});

export const RegisterPage = () => {
  const { register: registerAccount } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      organizationCode: '',
      password: '',
    },
  });

  const onSubmit = async (values) => {
    try {
      const user = await registerAccount({
        ...values,
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        phone: (values.phone || '').trim(),
        organizationCode: values.organizationCode.trim().toUpperCase(),
      });
      toast.success('Account created! Submit a household assignment request or contact your admin.');
      navigate(ROLE_HOME_PATHS[user.role] || '/', { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Registration failed'));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Resident Registration</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Join your community using the organization code provided by your administrator.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          <InputField
            label="Full Name"
            autoComplete="name"
            placeholder="Ananya Sharma"
            error={errors.name?.message}
            {...register('name')}
          />
          <InputField
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="ananya@example.com"
            error={errors.email?.message}
            {...register('email')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Phone Number"
              type="tel"
              autoComplete="tel"
              placeholder="+91 9876543210"
              error={errors.phone?.message}
              {...register('phone')}
            />
            <InputField
              label="Organization Code"
              autoComplete="organization"
              placeholder="GVRC"
              error={errors.organizationCode?.message}
              {...register('organizationCode')}
            />
          </div>
          <InputField
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="Min 8 chars, upper, lower & number"
            hint="At least 8 characters including uppercase, lowercase, and a number."
            error={errors.password?.message}
            {...register('password')}
          />

          <Button type="submit" loading={isSubmitting} icon={UserPlus} className="w-full">
            Create Resident Account
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-sky-600 hover:underline dark:text-sky-400">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

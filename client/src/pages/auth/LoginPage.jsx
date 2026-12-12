import { zodResolver } from '@hookform/resolvers/zod';
import { Droplets, Eye, EyeOff, LogIn } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/FormFields';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getApiErrorMessage } from '../../services/api';
import { ROLE_HOME_PATHS } from '../../utils/constants';

const normalizeEmail = (val = '') =>
  val.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();

const schema = z.object({
  email: z
    .string()
    .transform((v) => normalizeEmail(v))
    .pipe(z.string().min(1, 'Email address is required').email('Enter a valid email address')),
  password: z.string().min(1, 'Password is required'),
});

export const LoginPage = () => {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values) => {
    try {
      const user = await login({
        email: normalizeEmail(values.email),
        password: values.password,
      });
      toast.success(`Welcome back, ${user.name}`);
      navigate(ROLE_HOME_PATHS[user.role] || '/', { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Invalid login credentials'));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white">
            <Droplets className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Sign in to AquaGrid</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter your credentials to access your role workspace
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          <InputField
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="name@organization.com"
            error={errors.email?.message}
            {...register('email')}
          />
          <div className="relative">
            <InputField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              className="[&_input]:pr-10"
              error={errors.password?.message}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-[30px] rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs">
            <Link to="/forgot-password" className="font-medium text-sky-600 hover:underline dark:text-sky-400">
              Forgot password?
            </Link>
            <Link to="/register" className="font-medium text-slate-600 hover:underline dark:text-slate-300">
              Resident Sign Up
            </Link>
          </div>

          <Button type="submit" loading={isSubmitting} icon={LogIn} className="w-full">
            Sign In
          </Button>
        </form>
      </div>
    </div>
  );
};

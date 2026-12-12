import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { InputField } from '../../components/common/FormFields';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';

const requestSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

const resetSchema = z.object({
  token: z.string().min(10, 'Enter the reset token'),
  password: z
    .string()
    .min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Include uppercase letter')
    .regex(/[a-z]/, 'Include lowercase letter')
    .regex(/[0-9]/, 'Include number'),
});

export const ForgotPasswordPage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState('request');

  const reqForm = useForm({ resolver: zodResolver(requestSchema) });
  const resetForm = useForm({ resolver: zodResolver(resetSchema) });

  const onRequest = async (values) => {
    try {
      const res = await api.post('/auth/forgot-password', values);
      toast.success(res.data.message);
      setStep('reset');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onReset = async (values) => {
    try {
      const res = await api.post('/auth/reset-password', values);
      toast.success(res.data.message);
      navigate('/login');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Reset Password</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {step === 'request'
                ? 'Request a password reset token for your account'
                : 'Enter the reset token and choose a new password'}
            </p>
          </div>
        </div>

        {step === 'request' ? (
          <form onSubmit={reqForm.handleSubmit(onRequest)} className="mt-6 space-y-4">
            <InputField
              label="Account Email"
              type="email"
              placeholder="you@example.com"
              error={reqForm.formState.errors.email?.message}
              {...reqForm.register('email')}
            />
            <Button type="submit" loading={reqForm.formState.isSubmitting} className="w-full">
              Send Reset Instruction
            </Button>
            <button
              type="button"
              onClick={() => setStep('reset')}
              className="w-full text-center text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Already have a reset token?
            </button>
          </form>
        ) : (
          <form onSubmit={resetForm.handleSubmit(onReset)} className="mt-6 space-y-4">
            <InputField
              label="Reset Token"
              placeholder="Paste reset token"
              error={resetForm.formState.errors.token?.message}
              {...resetForm.register('token')}
            />
            <InputField
              label="New Password"
              type="password"
              placeholder="Min 8 chars, upper, lower & number"
              error={resetForm.formState.errors.password?.message}
              {...resetForm.register('password')}
            />
            <Button type="submit" loading={resetForm.formState.isSubmitting} className="w-full">
              Reset Password
            </Button>
            <button
              type="button"
              onClick={() => setStep('request')}
              className="w-full text-center text-xs font-medium text-slate-500 hover:underline"
            >
              Back to email request
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs text-slate-500">
          <Link to="/login" className="text-sky-600 hover:underline dark:text-sky-400">
            Return to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};

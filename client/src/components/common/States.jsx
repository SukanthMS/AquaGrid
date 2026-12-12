import { AlertCircle, Droplets, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export const EmptyState = ({
  icon: Icon = Droplets,
  title = 'No records found',
  description = 'There are no items matching your current view.',
  action = null,
}) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
      <Icon className="h-5 w-5" />
    </div>
    <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState = ({
  title = 'Unable to load data',
  message = 'An error occurred while communicating with the server.',
  onRetry = null,
}) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 px-6 py-10 text-center dark:border-rose-900/50 dark:bg-rose-950/20">
    <AlertCircle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
    <h3 className="mt-3 text-sm font-semibold text-rose-900 dark:text-rose-200">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-rose-700 dark:text-rose-300">{message}</p>
    {onRetry && (
      <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry} className="mt-4">
        Retry
      </Button>
    )}
  </div>
);

export const LoadingState = ({ rows = 4, className = '' }) => (
  <div className={`space-y-3 ${className}`}>
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="h-11 w-full animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800/70"
      />
    ))}
  </div>
);

export const LoadingSkeleton = LoadingState;

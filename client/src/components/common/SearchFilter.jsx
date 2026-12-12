import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';

export const SearchBar = ({
  value = '',
  onChange,
  placeholder = 'Search...',
  className = '',
}) => (
  <div className={`relative w-full sm:max-w-xs ${className}`}>
    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-8 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-sky-900"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Clear search"
        className="absolute right-2.5 top-2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    )}
  </div>
);

export const FilterPanel = ({
  children,
  activeCount = 0,
  defaultOpen = false,
  label = 'Filters',
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
          open || activeCount > 0
            ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span>{label}</span>
        {activeCount > 0 && (
          <span className="rounded-full bg-sky-600 px-1.5 py-0.2 text-[10px] font-semibold text-white">
            {activeCount}
          </span>
        )}
      </button>
      {open && (
        <div className="flex w-full flex-wrap items-center justify-end gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40">
          {children}
        </div>
      )}
    </div>
  );
};

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';
import { FilterPanel, SearchBar } from './SearchFilter';
import { EmptyState, LoadingState } from './States';

export const SimpleDataTable = ({
  columns = [],
  data = [],
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'No entries match your current view.',
  searchValue = '',
  onSearchChange = null,
  searchPlaceholder = 'Search...',
  filters = null,
  activeFilterCount = 0,
  collapsibleFilters = true,
  meta = null,
  onPageChange = null,
  rowKey = '_id',
}) => (
  <div className="rounded-xl border border-slate-200/80 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
    {(onSearchChange || filters) && (
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between">
        {onSearchChange ? (
          <SearchBar
            value={searchValue}
            onChange={onSearchChange}
            placeholder={searchPlaceholder}
          />
        ) : (
          <div />
        )}
        {filters &&
          (collapsibleFilters ? (
            <FilterPanel activeCount={activeFilterCount}>{filters}</FilterPanel>
          ) : (
            <div className="flex flex-wrap items-center gap-2">{filters}</div>
          ))}
      </div>
    )}

    {loading ? (
      <div className="p-5">
        <LoadingState rows={5} />
      </div>
    ) : !data.length ? (
      <div className="p-5">
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-3 ${col.className || ''}`}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {data.map((row, idx) => (
              <tr
                key={row[rowKey] || idx}
                className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-slate-700 dark:text-slate-300 ${col.cellClassName || ''}`}
                  >
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}

    {meta && meta.totalPages > 1 && onPageChange && (
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span>
          Page <strong className="text-slate-900 dark:text-white">{meta.page}</strong> of{' '}
          <strong className="text-slate-900 dark:text-white">{meta.totalPages}</strong> ({meta.total}{' '}
          records)
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={ChevronLeft}
            disabled={meta.page <= 1}
            onClick={() => onPageChange(meta.page - 1)}
          >
            Prev
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={meta.page >= meta.totalPages}
            onClick={() => onPageChange(meta.page + 1)}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    )}
  </div>
);

export const DataTable = SimpleDataTable;

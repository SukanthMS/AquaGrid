import { useEffect, useState } from 'react';
import { DataTable } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';

export const AuditLogsPage = ({ title = 'Audit Logs' }) => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get('/audit-logs', {
          params: { page, limit: 20, search: search || undefined },
        });
        setRows(res.data.data || []);
        setMeta(res.data.meta);
      } catch (err) {
        toast.error(getApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [page, search]);

  const columns = [
    { key: 'createdAt', label: 'Timestamp', render: (r) => formatDate(r.createdAt, true) },
    {
      key: 'userName',
      label: 'Actor',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-900 dark:text-white">{r.userName}</p>
          <p className="text-slate-500">{r.role}</p>
        </div>
      ),
    },
    { key: 'action', label: 'Action', render: (r) => <StatusBadge value="APPROVED" label={r.action} /> },
    { key: 'entityType', label: 'Entity' },
    { key: 'summary', label: 'Summary' },
  ];

  return (
    <div>
      <PageHeader
        title={title}
        description="Immutable audit trail of operational, billing, and security activities."
        breadcrumbs={[{ label: title }]}
      />

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        searchValue={search}
        onSearchChange={(val) => {
          setPage(1);
          setSearch(val);
        }}
        searchPlaceholder="Search action, actor, or summary..."
      />
    </div>
  );
};

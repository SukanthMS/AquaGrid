import { useEffect, useMemo, useState } from 'react';
import { SimpleDataTable } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatCurrency, formatDate, formatVolumeM3 } from '../../utils/formatters';

export const ResidentBillsPage = () => {
  const { toast } = useToast();
  const [tab, setTab] = useState('bills');
  const [bills, setBills] = useState([]);
  const [billsMeta, setBillsMeta] = useState(null);
  const [billsPage, setBillsPage] = useState(1);
  const [billsSearch, setBillsSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [payments, setPayments] = useState([]);
  const [paymentsMeta, setPaymentsMeta] = useState(null);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/bills', {
        params: { page: billsPage, limit: 15, paymentStatus: statusFilter || undefined },
      }),
      api.get('/payments', {
        params: { page: paymentsPage, limit: 15 },
      }),
    ])
      .then(([bRes, pRes]) => {
        setBills(bRes.data.data || []);
        setBillsMeta(bRes.data.meta || null);
        setPayments(pRes.data.data || []);
        setPaymentsMeta(pRes.data.meta || null);
      })
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [billsPage, statusFilter, paymentsPage]);

  const filteredBills = useMemo(() => {
    const q = billsSearch.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter && b.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.billingPeriod?.toLowerCase().includes(q) ||
        b.billCode?.toLowerCase().includes(q)
      );
    });
  }, [bills, billsSearch, statusFilter]);

  const billColumns = [
    { key: 'billingPeriod', label: 'Billing Period', render: (r) => <span className="font-medium text-slate-900 dark:text-white">{r.billingPeriod}</span> },
    { key: 'totalConsumptionM3', label: 'Water Used', render: (r) => formatVolumeM3(r.totalConsumptionM3) },
    { key: 'totalAmount', label: 'Total Amount', render: (r) => <strong>{formatCurrency(r.totalAmount)}</strong> },
    { key: 'amountPaid', label: 'Paid', render: (r) => formatCurrency(r.amountPaid) },
    { key: 'dueDate', label: 'Due Date', render: (r) => formatDate(r.dueDate) },
    { key: 'paymentStatus', label: 'Status', render: (r) => <StatusBadge value={r.paymentStatus} /> },
  ];

  const paymentColumns = [
    { key: 'paidAt', label: 'Date', render: (r) => formatDate(r.paidAt, true) },
    { key: 'bill', label: 'Period', render: (r) => r.billId?.billingPeriod || r.billId?.billCode || '—' },
    { key: 'amount', label: 'Amount Paid', render: (r) => <strong>{formatCurrency(r.amount)}</strong> },
    { key: 'paymentMethod', label: 'Method', render: (r) => <StatusBadge value={r.paymentMethod} /> },
    { key: 'referenceNumber', label: 'Reference', render: (r) => r.referenceNumber || '—' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Water Bills"
        description="View monthly water statements and payment receipts for your household."
        breadcrumbs={[{ label: 'Dashboard', to: '/resident' }, { label: 'My Bills' }]}
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('bills')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'bills'
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Water Bills ({billsMeta?.total ?? bills.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'payments'
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Payment History ({paymentsMeta?.total ?? payments.length})
        </button>
      </div>

      {tab === 'bills' ? (
        <SimpleDataTable
          columns={billColumns}
          data={filteredBills}
          loading={loading}
          meta={billsMeta}
          onPageChange={setBillsPage}
          searchValue={billsSearch}
          onSearchChange={setBillsSearch}
          searchPlaceholder="Search billing period (e.g. 2026-04)..."
          activeFilterCount={statusFilter ? 1 : 0}
          filters={
            <select
              value={statusFilter}
              onChange={(e) => {
                setBillsPage(1);
                setStatusFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIALLY_PAID">Partially Paid</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
            </select>
          }
          emptyTitle="No water bills yet"
          emptyDescription="Generated monthly bills for your assigned household will appear here."
        />
      ) : (
        <SimpleDataTable
          columns={paymentColumns}
          data={payments}
          loading={loading}
          meta={paymentsMeta}
          onPageChange={setPaymentsPage}
          emptyTitle="No payments recorded yet"
          emptyDescription="Offline payments confirmed by your administrator will appear here."
        />
      )}
    </div>
  );
};

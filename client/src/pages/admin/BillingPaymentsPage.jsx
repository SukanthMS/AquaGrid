import { CreditCard, Plus, Receipt } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { SimpleDataTable } from '../../components/common/DataTable';
import { InputField, SelectField } from '../../components/common/FormFields';
import { FormSection } from '../../components/common/FormSection';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { formatCurrency, formatDate, formatVolumeM3 } from '../../utils/formatters';

const VALID_TABS = ['bills', 'tariffs', 'payments'];

export const BillingPaymentsPage = () => {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab = VALID_TABS.includes(tabParam) ? tabParam : 'bills';

  const setTab = (nextTab) => setSearchParams({ tab: nextTab });

  const [bills, setBills] = useState([]);
  const [billsMeta, setBillsMeta] = useState(null);
  const [billsPage, setBillsPage] = useState(1);
  const [billsSearch, setBillsSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [tariffs, setTariffs] = useState([]);
  const [payments, setPayments] = useState([]);
  const [paymentsMeta, setPaymentsMeta] = useState(null);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsSearch, setPaymentsSearch] = useState('');

  const [buildings, setBuildings] = useState([]);
  const [households, setHouseholds] = useState([]);
  const [loading, setLoading] = useState(true);

  const [genOpen, setGenOpen] = useState(false);
  const [billingPeriod, setBillingPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [householdId, setHouseholdId] = useState('');
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [otherCharges, setOtherCharges] = useState(0);
  const [adjustments, setAdjustments] = useState(0);

  const [tariffOpen, setTariffOpen] = useState(false);
  const [tName, setTName] = useState('');
  const [tBuilding, setTBuilding] = useState('');
  const [tConn, setTConn] = useState('ALL');
  const [tFixed, setTFixed] = useState(150);
  const [tRate, setTRate] = useState(40);

  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payRef, setPayRef] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [bRes, tRes, pRes] = await Promise.all([
        api.get('/bills', {
          params: {
            page: billsPage,
            limit: 15,
            paymentStatus: statusFilter || undefined,
            search: billsSearch || undefined,
          },
        }),
        api.get('/tariffs'),
        api.get('/payments', {
          params: {
            page: paymentsPage,
            limit: 15,
            search: paymentsSearch || undefined,
          },
        }),
      ]);
      setBills(bRes.data.data || []);
      setBillsMeta(bRes.data.meta || null);
      setTariffs(tRes.data.data || []);
      setPayments(pRes.data.data || []);
      setPaymentsMeta(pRes.data.meta || null);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [billsPage, billsSearch, statusFilter, paymentsPage, paymentsSearch]);

  useEffect(() => {
    Promise.all([api.get('/buildings?limit=100'), api.get('/households?limit=200')])
      .then(([b, h]) => {
        setBuildings(b.data.data || []);
        setHouseholds(h.data.data || []);
      })
      .catch(() => {});
  }, []);

  const filteredBills = useMemo(() => {
    const q = billsSearch.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter && b.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.householdId?.householdNumber?.toLowerCase().includes(q) ||
        b.billingPeriod?.toLowerCase().includes(q) ||
        b.billCode?.toLowerCase().includes(q)
      );
    });
  }, [bills, billsSearch, statusFilter]);

  const filteredPayments = useMemo(() => {
    const q = paymentsSearch.trim().toLowerCase();
    if (!q) return payments;
    return payments.filter(
      (p) =>
        p.householdId?.householdNumber?.toLowerCase().includes(q) ||
        p.referenceNumber?.toLowerCase().includes(q) ||
        p.billId?.billCode?.toLowerCase().includes(q)
    );
  }, [payments, paymentsSearch]);

  const onGenerateBills = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/bills/generate', {
        billingPeriod,
        householdId: householdId || null,
        dueDate,
        otherCharges: Number(otherCharges),
        adjustments: Number(adjustments),
      });
      toast.success(res.data.message);
      setGenOpen(false);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onCreateTariff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/tariffs', {
        name: tName,
        buildingId: tBuilding || null,
        connectionType: tConn,
        fixedCharge: Number(tFixed),
        ratePerM3: Number(tRate),
      });
      toast.success('Tariff saved');
      setTariffOpen(false);
      setTName('');
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const onRecordPayment = async (e) => {
    e.preventDefault();
    try {
      await api.post('/payments', {
        billId: payTarget._id,
        amount: Number(payAmount),
        paymentMethod: payMethod,
        referenceNumber: payRef,
      });
      toast.success('Payment recorded');
      setPayTarget(null);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const billColumns = [
    {
      key: 'household',
      label: 'Household',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">
            {r.householdId?.householdNumber || '—'}
          </p>
          <p className="text-xs text-slate-500">{r.buildingId?.name || r.buildingId?.code || ''}</p>
        </div>
      ),
    },
    { key: 'billingPeriod', label: 'Period' },
    { key: 'usage', label: 'Usage', render: (r) => formatVolumeM3(r.totalConsumptionM3) },
    {
      key: 'amount',
      label: 'Total / Paid',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-900 dark:text-white">
            {formatCurrency(r.totalAmount)}
          </p>
          <p className="text-slate-500">Paid: {formatCurrency(r.amountPaid)}</p>
        </div>
      ),
    },
    { key: 'dueDate', label: 'Due Date', render: (r) => formatDate(r.dueDate) },
    { key: 'paymentStatus', label: 'Status', render: (r) => <StatusBadge value={r.paymentStatus} /> },
    {
      key: 'actions',
      label: 'Action',
      render: (r) =>
        r.paymentStatus !== 'PAID' ? (
          <Button
            size="sm"
            variant="secondary"
            icon={CreditCard}
            onClick={() => {
              setPayTarget(r);
              setPayAmount(String((r.totalAmount - r.amountPaid).toFixed(2)));
              setPayRef('');
            }}
          >
            Record Payment
          </Button>
        ) : (
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Settled</span>
        ),
    },
  ];

  const tariffColumns = [
    { key: 'name', label: 'Tariff Name' },
    { key: 'building', label: 'Building Scope', render: (r) => r.buildingId?.name || 'All Buildings' },
    { key: 'connectionType', label: 'Connection', render: (r) => <StatusBadge value={r.connectionType} /> },
    { key: 'fixedCharge', label: 'Fixed Charge', render: (r) => formatCurrency(r.fixedCharge) },
    { key: 'ratePerM3', label: 'Rate / m³', render: (r) => formatCurrency(r.ratePerM3) },
    { key: 'isActive', label: 'Status', render: (r) => <StatusBadge value={r.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
  ];

  const paymentColumns = [
    {
      key: 'household',
      label: 'Household',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">
            {r.householdId?.householdNumber || '—'}
          </p>
          <p className="text-xs text-slate-500">{r.billId?.billingPeriod || r.billId?.billCode || ''}</p>
        </div>
      ),
    },
    { key: 'amount', label: 'Amount Paid', render: (r) => <strong>{formatCurrency(r.amount)}</strong> },
    { key: 'paymentMethod', label: 'Method', render: (r) => <StatusBadge value={r.paymentMethod} /> },
    { key: 'referenceNumber', label: 'Reference', render: (r) => r.referenceNumber || '—' },
    { key: 'paidAt', label: 'Paid On', render: (r) => formatDate(r.paidAt, true) },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & Payments"
        description="Manage water rate plans, generate monthly household bills, and record payments."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Billing & Payments' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={Plus} onClick={() => setTariffOpen(true)}>
              Add Tariff
            </Button>
            <Button icon={Receipt} onClick={() => setGenOpen(true)}>
              Generate Bills
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'bills', label: `Water Bills (${billsMeta?.total ?? bills.length})` },
          { id: 'tariffs', label: `Tariffs (${tariffs.length})` },
          { id: 'payments', label: `Payments (${paymentsMeta?.total ?? payments.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.id
                ? 'bg-sky-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'bills' && (
        <SimpleDataTable
          columns={billColumns}
          data={filteredBills}
          loading={loading}
          meta={billsMeta}
          onPageChange={setBillsPage}
          searchValue={billsSearch}
          onSearchChange={(v) => {
            setBillsPage(1);
            setBillsSearch(v);
          }}
          searchPlaceholder="Search unit or billing period..."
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
              <option value="">All Payment Statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIALLY_PAID">Partially Paid</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
            </select>
          }
        />
      )}

      {tab === 'tariffs' && (
        <SimpleDataTable
          columns={tariffColumns}
          data={tariffs}
          loading={loading}
          emptyTitle="No tariffs configured"
          emptyDescription="Add a rate plan to calculate household bills automatically."
        />
      )}

      {tab === 'payments' && (
        <SimpleDataTable
          columns={paymentColumns}
          data={filteredPayments}
          loading={loading}
          meta={paymentsMeta}
          onPageChange={setPaymentsPage}
          searchValue={paymentsSearch}
          onSearchChange={(v) => {
            setPaymentsPage(1);
            setPaymentsSearch(v);
          }}
          searchPlaceholder="Search unit or reference number..."
          emptyTitle="No payments recorded"
          emptyDescription="Recorded payments against household water bills will appear here."
        />
      )}

      <Modal open={genOpen} onClose={() => setGenOpen(false)} title="Generate Monthly Water Bills">
        <form onSubmit={onGenerateBills} className="space-y-4">
          <FormSection title="Billing Scope">
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                label="Billing Period"
                type="month"
                value={billingPeriod}
                onChange={(e) => setBillingPeriod(e.target.value)}
                required
              />
              <SelectField
                label="Household"
                placeholder="All Active Households"
                value={householdId}
                onChange={(e) => setHouseholdId(e.target.value)}
                options={households.map((h) => ({
                  value: h._id,
                  label: `${h.buildingId?.code || ''} - ${h.householdNumber}`,
                }))}
              />
            </div>
          </FormSection>
          <FormSection title="Dates & Adjustments">
            <div className="grid gap-3 sm:grid-cols-3">
              <InputField label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
              <InputField label="Other Charges (₹)" type="number" min="0" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} />
              <InputField label="Adjustments (₹)" type="number" min="0" value={adjustments} onChange={(e) => setAdjustments(e.target.value)} />
            </div>
          </FormSection>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setGenOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Generate Bills</Button>
          </div>
        </form>
      </Modal>

      <Modal open={tariffOpen} onClose={() => setTariffOpen(false)} title="Configure Water Tariff">
        <form onSubmit={onCreateTariff} className="space-y-4">
          <FormSection title="Tariff Scope">
            <InputField label="Tariff Name" placeholder="Residential Standard" value={tName} onChange={(e) => setTName(e.target.value)} required />
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField
                label="Building (Optional)"
                placeholder="Organization-wide"
                value={tBuilding}
                onChange={(e) => setTBuilding(e.target.value)}
                options={buildings.map((b) => ({ value: b._id, label: b.name }))}
              />
              <SelectField
                label="Connection Type"
                value={tConn}
                onChange={(e) => setTConn(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All Connection Types' },
                  { value: 'RESIDENTIAL', label: 'Residential' },
                  { value: 'COMMERCIAL', label: 'Commercial' },
                  { value: 'COMMON', label: 'Common' },
                  { value: 'INDUSTRIAL', label: 'Industrial' },
                ]}
              />
            </div>
          </FormSection>
          <FormSection title="Pricing">
            <div className="grid gap-3 sm:grid-cols-2">
              <InputField label="Fixed Monthly Charge (₹)" type="number" min="0" value={tFixed} onChange={(e) => setTFixed(e.target.value)} required />
              <InputField label="Rate per m³ (₹)" type="number" min="0" step="0.5" value={tRate} onChange={(e) => setTRate(e.target.value)} required />
            </div>
          </FormSection>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setTariffOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Tariff</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment • ${payTarget?.householdId?.householdNumber || ''}`}
      >
        <form onSubmit={onRecordPayment} className="space-y-4">
          <InputField
            label="Payment Amount (₹)"
            type="number"
            step="0.01"
            min="0.01"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            required
          />
          <SelectField
            label="Payment Method"
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            options={[
              { value: 'UPI', label: 'UPI' },
              { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
              { value: 'CASH', label: 'Cash' },
              { value: 'CHEQUE', label: 'Cheque' },
              { value: 'OTHER', label: 'Other' },
            ]}
          />
          <InputField
            label="Reference / Receipt Number"
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPayTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Record Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

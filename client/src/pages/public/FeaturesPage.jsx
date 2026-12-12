import {
  Bell,
  Building2,
  Droplets,
  FileSpreadsheet,
  MapPin,
  Receipt,
  ShieldAlert,
  Truck,
  Waves,
  Wrench,
} from 'lucide-react';

const MODULES = [
  { icon: Building2, title: 'Buildings & Households', desc: 'Organize multi-building communities, floors, units, occupancy, and resident assignments.' },
  { icon: Droplets, title: 'Meters & Readings', desc: 'Household, main building, common-area & industrial meters with monotonic validation and unit conversion (m³ / L).' },
  { icon: Waves, title: 'Tanks & Reservoirs', desc: 'Atomic inflow/outflow tracking, utilization thresholds, low-water and overflow alerts.' },
  { icon: ShieldAlert, title: 'Anomaly & Leakage Engine', desc: 'Statistical checks for sudden spikes, continuous flow, night-time usage, building imbalance, and tank drops.' },
  { icon: Truck, title: 'Tanker & Shortage Operations', desc: 'Resident tanker requests, scheduled deliveries, supply-days estimation, and shortage notices.' },
  { icon: Wrench, title: 'Maintenance & Complaints', desc: 'Photo-backed resident issue reporting, staff task assignment, inspection logs, and resolution tracking.' },
  { icon: Receipt, title: 'Tariffs & Monthly Billing', desc: 'Building/connection tariffs, duplicate-safe bill generation, offline payment ledger, and status tracking.' },
  { icon: FileSpreadsheet, title: 'CSV Import & PDF Reports', desc: 'Bulk meter reading imports via PapaParse and downloadable CSV & PDF operational reports.' },
  { icon: MapPin, title: 'OpenStreetMap Infrastructure Map', desc: 'Visualize buildings, tanks, tanker delivery addresses, and complaints using real saved coordinates.' },
  { icon: Bell, title: 'Real-Time Socket.IO Alerts', desc: 'Instant in-app notifications backed by persistent MongoDB records.' },
];

export const FeaturesPage = () => (
  <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Platform Modules</h1>
      <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
        Every module in AquaGrid connects directly to MongoDB and enforces role-based permissions
        and organization isolation.
      </p>
    </div>

    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {MODULES.map((m) => {
        const Icon = m.icon;
        return (
          <div
            key={m.title}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <Icon className="h-6 w-6 text-sky-600 dark:text-sky-400" />
            <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
              {m.title}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{m.desc}</p>
          </div>
        );
      })}
    </div>
  </div>
);

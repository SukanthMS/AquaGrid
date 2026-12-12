import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Droplets,
  Gauge,
  ShieldCheck,
  Waves,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const CAPABILITIES = [
  {
    icon: Gauge,
    title: 'Meter & Consumption Intelligence',
    desc: 'Track manual, CSV-imported, or optional simulated meter readings in cubic metres and litres with strict validation.',
  },
  {
    icon: Waves,
    title: 'Tank & Distribution Control',
    desc: 'Monitor underground and overhead reservoirs atomically, prevent over-allocation, and manage scheduled water distribution.',
  },
  {
    icon: Activity,
    title: 'Software Anomaly Detection',
    desc: 'Detect sudden usage spikes, night-time flow anomalies, building meter imbalances, and unexpected tank drops.',
  },
  {
    icon: Wrench,
    title: 'Complaints & Tanker Logistics',
    desc: 'End-to-end leakage complaint resolution with photo evidence plus resident tanker requests and delivery tracking.',
  },
  {
    icon: BarChart3,
    title: 'Automated Water Billing',
    desc: 'Configurable tariffs per building or household type, duplicate-safe monthly billing, and offline payment history.',
  },
  {
    icon: ShieldCheck,
    title: 'Multi-Tenant RBAC Isolation',
    desc: 'Strict organization-level data isolation across 5 distinct operational roles with immutable audit logging.',
  },
];

export const LandingPage = () => (
  <div>
    <section className="border-b border-slate-200/70 bg-gradient-to-b from-sky-50/70 via-white to-white py-16 dark:border-slate-800 dark:from-navy-900/40 dark:via-slate-950 dark:to-slate-950 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1 text-xs font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
            <Droplets className="h-3.5 w-3.5" />
            Software-First Water Resource Operations SaaS
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
            Intelligent Water Resource & Distribution Management
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
            AquaGrid unifies meter monitoring, reservoir storage, distribution scheduling, anomaly
            detection, maintenance workflows, and household billing in a single multi-tenant
            platform — with zero hardware lock-in.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-sky-700"
            >
              Access Platform
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/features"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Explore Modules
            </Link>
          </div>
        </div>
      </div>
    </section>

    <section className="py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            Built for Residential, Campus & Industrial Water Operations
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Designed for apartments, gated communities, educational campuses, commercial towers,
            and industrial facilities.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {cap.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {cap.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>

    <section className="border-t border-slate-200 bg-slate-50 py-14 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-sky-400">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Ready to streamline community water management?
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Residents can register directly using an organization code, or sign in with your
              assigned staff credentials.
            </p>
          </div>
        </div>
        <Link
          to="/register"
          className="shrink-0 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
        >
          Resident Registration
        </Link>
      </div>
    </section>
  </div>
);

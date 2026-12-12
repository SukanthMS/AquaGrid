import { CheckCircle2, Cpu, Database, Lock } from 'lucide-react';

export const AboutPage = () => (
  <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
    <h1 className="text-3xl font-bold text-slate-900 dark:text-white">About AquaGrid</h1>
    <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
      AquaGrid is a production-oriented software platform built to modernize water governance for
      multi-building organizations. Rather than requiring costly IoT sensor deployments upfront,
      AquaGrid operates reliably through manual meter logs, bulk CSV imports, and an optional
      clearly-labelled simulation engine — while remaining architected for future telemetry
      integrations.
    </p>

    <div className="mt-10 grid gap-6 md:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <Lock className="h-6 w-6 text-sky-600" />
        <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">
          Strict Tenant Isolation
        </h3>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Every organization record is isolated at both middleware and query levels across all five
          user roles.
        </p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <Database className="h-6 w-6 text-sky-600" />
        <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">
          Verifiable Audit Trail
        </h3>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Meter submissions, corrections, bill generation, payments, and distribution updates are
          recorded in immutable audit logs.
        </p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <Cpu className="h-6 w-6 text-sky-600" />
        <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">
          Honest Data Provenance
        </h3>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Every reading records its source (MANUAL, CSV_IMPORT, or SIMULATED) so simulated test data
          is never confused with actual field measurements.
        </p>
      </div>
    </div>

    <div className="mt-10 rounded-xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
        Supported Operational Roles
      </h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {[
          'Super Admin — Multi-organization onboarding, platform analytics & global settings',
          'Organization Admin — Buildings, households, meters, tariffs, billing & staff',
          'Water Manager — Readings, tank storage, distributions, tankers & shortages',
          'Maintenance Staff — Assigned tasks, leakage inspections & repair completion',
          'Resident — Household consumption, bills, payments, complaints & tanker requests',
        ].map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  </div>
);

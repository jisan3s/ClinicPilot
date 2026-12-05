import Link from 'next/link';
import { apiGet } from '@/lib/api';
import type { Metrics } from '@/lib/types';
import { formatMinutes } from '@/lib/format';

export const instant = false;

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default async function MetricsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const { days } = await searchParams;
  const range = ['7', '30', '90'].includes(days ?? '') ? days! : '30';
  const m = await apiGet<Metrics>(`/metrics?days=${range}`);
  const total = Object.values(m.byStatus).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Metrics</h1>
        <div className="flex gap-1 text-sm">
          {['7', '30', '90'].map((d) => (
            <Link key={d} href={`/metrics?days=${d}`}
              className={`rounded-md border border-slate-200 px-3 py-1 ${range === d ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}>
              {d} days
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="Leads" value={String(m.leadsInPeriod)} hint={`last ${m.days} days`} />
        <Card label="Booking rate" value={m.bookingRate === null ? '—' : `${Math.round(m.bookingRate * 100)}%`} hint={`${m.booked} booked (spam excluded)`} />
        <Card label="Avg first response" value={formatMinutes(m.avgFirstResponseMinutes)} hint="enquiry to first sent reply" />
        <Card label="AI cost" value={`$${m.aiCostUsd.toFixed(4)}`} hint={m.leadsInPeriod ? `$${(m.aiCostUsd / m.leadsInPeriod).toFixed(4)} per lead` : undefined} />
        <Card label="Drafts awaiting approval" value={String(m.awaitingApproval)} />
        <Card label="Open emergencies" value={String(m.openEmergencies)} />
        <Card label="Needs manual review" value={String(m.needsReview)} />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold">Leads by status</h2>
        {(['NEW', 'CONTACTED', 'BOOKED', 'LOST'] as const).map((s) => (
          <div key={s} className="mb-2 flex items-center gap-3 text-sm">
            <span className="w-24 text-slate-600">{s.toLowerCase()}</span>
            <div className="h-3 flex-1 rounded bg-slate-100">
              <div className="h-3 rounded bg-slate-700" style={{ width: total ? `${(m.byStatus[s] / total) * 100}%` : '0%' }} />
            </div>
            <span className="w-8 text-right">{m.byStatus[s]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
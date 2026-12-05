import Link from 'next/link';
import { apiGet } from '@/lib/api';
import type { Lead } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { IntentBadge, StatusBadge, UrgencyBadge } from '@/components/badges';
import { AutoRefresh } from '@/components/auto-refresh';

const FILTERS = ['ALL', 'NEW', 'CONTACTED', 'BOOKED', 'LOST'] as const;

export const instant = false;

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const active = FILTERS.includes(status as (typeof FILTERS)[number]) ? status! : 'ALL';
  const qs = active === 'ALL' ? '' : `?status=${active}`;
  const leads = await apiGet<Lead[]>(`/leads${qs}`);

  // Emergencies first, then leads needing manual review, then newest first.
  const rank = (l: Lead) => (l.intent === 'emergency' ? 0 : l.needsReview ? 1 : 2);
  const sorted = [...leads].sort(
    (a, b) => rank(a) - rank(b) || +new Date(b.createdAt) - +new Date(a.createdAt),
  );
  const openEmergencies = leads.filter(
    (l) => l.intent === 'emergency' && (l.status === 'NEW' || l.status === 'CONTACTED'),
  ).length;

  return (
    <div className="space-y-4">
      <AutoRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Leads</h1>
        <div className="flex gap-1 text-sm">
          {FILTERS.map((f) => (
            <Link key={f} href={f === 'ALL' ? '/leads' : `/leads?status=${f}`}
              className={`rounded-md px-3 py-1 ${active === f ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'} border border-slate-200`}>
              {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
            </Link>
          ))}
        </div>
      </div>

      {openEmergencies > 0 && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>{openEmergencies} possible emergency {openEmergencies === 1 ? 'enquiry' : 'enquiries'}.</strong>{' '}
          Contact these patients by phone now.
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Patient</th>
              <th className="px-4 py-2">Message</th>
              <th className="px-4 py-2">Intent</th>
              <th className="px-4 py-2">Urgency</th>
              <th className="px-4 py-2">Score</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Received</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No leads yet.</td></tr>
            )}
            {sorted.map((l) => (
              <tr key={l.id} className={`border-b border-slate-100 hover:bg-slate-50 ${l.intent === 'emergency' ? 'bg-red-50/60' : ''}`}>
                <td className="px-4 py-3">
                  <Link href={`/leads/${l.id}`} className="font-medium text-slate-900 hover:underline">{l.name}</Link>
                  <div className="text-xs text-slate-500">{l.email ?? l.phone}</div>
                </td>
                <td className="max-w-xs px-4 py-3 text-slate-600">
                  <span className="line-clamp-2">{l.message}</span>
                  {l.needsReview && <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 text-xs text-amber-800">needs manual review</span>}
                </td>
                <td className="px-4 py-3"><IntentBadge intent={l.intent} /></td>
                <td className="px-4 py-3"><UrgencyBadge urgency={l.urgency} /></td>
                <td className="px-4 py-3">{l.score ?? '—'}</td>
                <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">{timeAgo(l.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
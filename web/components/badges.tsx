const base = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium';

export function UrgencyBadge({ urgency }: { urgency: string | null }) {
  const map: Record<string, string> = {
    high: 'bg-red-100 text-red-700',
    medium: 'bg-amber-100 text-amber-700',
    low: 'bg-slate-100 text-slate-600',
  };
  if (!urgency) return <span className="text-slate-400">—</span>;
  return <span className={`${base} ${map[urgency] ?? map.low}`}>{urgency}</span>;
}

export function IntentBadge({ intent }: { intent: string | null }) {
  if (!intent) return <span className="text-slate-400">analyzing…</span>;
  const cls = intent === 'emergency' ? 'bg-red-600 text-white' : 'bg-blue-50 text-blue-700';
  return <span className={`${base} ${cls}`}>{intent}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    NEW: 'bg-blue-100 text-blue-700',
    CONTACTED: 'bg-indigo-100 text-indigo-700',
    BOOKED: 'bg-green-100 text-green-700',
    LOST: 'bg-slate-200 text-slate-600',
  };
  return <span className={`${base} ${map[status] ?? ''}`}>{status.toLowerCase()}</span>;
}
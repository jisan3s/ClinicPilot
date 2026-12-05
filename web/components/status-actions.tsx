'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiCall } from '@/lib/client-api';
import type { LeadStatus } from '@/lib/types';

export function StatusActions({ leadId, status }: { leadId: string; status: LeadStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function set(next: LeadStatus) {
    if (next === 'LOST' && !confirm('Mark this lead as lost? Pending follow-ups will be cancelled.')) return;
    setBusy(true);
    setError(null);
    try {
      await apiCall(`leads/${leadId}/status`, 'PATCH', { status: next });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const btn = 'rounded-md border px-3 py-1.5 text-sm disabled:opacity-40';
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {status === 'NEW' && <button disabled={busy} onClick={() => set('CONTACTED')} className={`${btn} border-slate-300 bg-white`}>Mark contacted</button>}
        {status !== 'BOOKED' && <button disabled={busy} onClick={() => set('BOOKED')} className={`${btn} border-green-600 bg-green-600 text-white`}>Mark booked</button>}
        {status !== 'LOST' && <button disabled={busy} onClick={() => set('LOST')} className={`${btn} border-slate-300 bg-white text-slate-600`}>Mark lost</button>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
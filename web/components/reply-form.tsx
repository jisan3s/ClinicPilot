'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiCall } from '@/lib/client-api';

export function ReplyForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiCall(`leads/${leadId}/reply`, 'POST', { body: text });
      setText('');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-lg border border-slate-200 bg-white p-4">
      <h3 className="mb-2 text-sm font-semibold">Log a reply from the patient</h3>
      <p className="mb-2 text-xs text-slate-500">This stops any pending follow-ups.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000}
        placeholder="What did the patient say?"
        className="w-full rounded-md border border-slate-300 p-2 text-sm" />
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy || !text.trim()}
        className="mt-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:opacity-40">
        {busy ? 'Saving…' : 'Save reply'}
      </button>
    </form>
  );
}
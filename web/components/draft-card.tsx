'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiCall } from '@/lib/client-api';

interface Props {
  messageId: string;
  reviewReason?: string | null;
  initialText: string;
  leadName: string;
  leadEmail: string | null;
}

export function DraftCard({ messageId, initialText, leadName, leadEmail, reviewReason }: Props) {
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState<'send' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function approve() {
    if (!leadEmail) return;
    if (!confirm(`Send this email to ${leadName} (${leadEmail})?`)) return;
    setBusy('send');
    setError(null);
    try {
      if (text.trim() !== initialText.trim()) {
        await apiCall(`messages/${messageId}`, 'PATCH', { body: text });
      }
      await apiCall(`messages/${messageId}/approve`, 'POST');
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function reject() {
    if (!confirm('Discard this draft?')) return;
    setBusy('reject');
    setError(null);
    try {
      await apiCall(`messages/${messageId}/reject`, 'POST');
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Draft reply, awaiting your approval</h3>
        <span className="text-xs text-slate-500">{leadEmail ? `To: ${leadEmail}` : 'No email on file'}</span>
      </div>
      {reviewReason && <p className="mb-3 text-sm text-amber-900">{reviewReason}</p>}
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6}
        className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm" />
      {!leadEmail && (
        <p className="mt-2 text-xs text-amber-700">
          This patient left only a phone number. Copy the text, contact them by phone or message, then discard the draft.
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={approve} disabled={!leadEmail || busy !== null}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
          {busy === 'send' ? 'Sending…' : 'Approve and send'}
        </button>
        <button onClick={copy} className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm">
          {copied ? 'Copied' : 'Copy text'}
        </button>
        <button onClick={reject} disabled={busy !== null}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-600 disabled:opacity-40">
          {busy === 'reject' ? 'Discarding…' : 'Discard'}
        </button>
      </div>
    </div>
  );
}
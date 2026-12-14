'use client';
import { useId, useState } from 'react';
import { apiCall } from '@/lib/client-api';

export function LeadForm({ clinicId }: { clinicId: string }) {
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const f = new FormData(e.currentTarget);
    try {
      await apiCall('leads', 'POST', {
        clinicId,
        name: f.get('name'),
        email: f.get('email'),
        phone: f.get('phone'),
        message: f.get('message'),
        website: f.get('website'), // honeypot
      });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status" className="rounded-md bg-green-50 p-4 text-sm text-green-800">
        Thank you. We have received your enquiry and will reply soon. If this is an emergency, please call the clinic or go to the nearest emergency department.
      </div>
    );
  }

  const input = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm';
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <label htmlFor={`${formId}-name`} className="mb-1 block text-sm font-medium">Your name</label>
        <input id={`${formId}-name`} name="name" required minLength={2} maxLength={80} className={input} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${formId}-email`} className="mb-1 block text-sm font-medium">Email</label>
          <input id={`${formId}-email`} name="email" type="email" className={input} />
        </div>
        <div>
          <label htmlFor={`${formId}-phone`} className="mb-1 block text-sm font-medium">Phone</label>
          <input id={`${formId}-phone`} name="phone" type="tel" className={input} />
        </div>
      </div>
      <p className="text-xs text-slate-500">Please give at least an email or a phone number.</p>
      <div>
        <label htmlFor={`${formId}-message`} className="mb-1 block text-sm font-medium">How can we help?</label>
        <textarea id={`${formId}-message`} name="message" required minLength={5} maxLength={1000} rows={4} className={input} />
      </div>
      {/* Honeypot: hidden from people, bots tend to fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor={`${formId}-website`}>Leave this empty</label>
        <input id={`${formId}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy}
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {busy ? 'Sending…' : 'Send enquiry'}
      </button>
    </form>
  );
}
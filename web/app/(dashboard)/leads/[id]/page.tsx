import Link from 'next/link';
import { apiGet } from '@/lib/api';
import type { LeadDetail } from '@/lib/types';
import { formatDateTime } from '@/lib/format';
import { IntentBadge, StatusBadge, UrgencyBadge } from '@/components/badges';
import { DraftCard } from '@/components/draft-card';
import { StatusActions } from '@/components/status-actions';
import { ReplyForm } from '@/components/reply-form';
import { AutoRefresh } from '@/components/auto-refresh';

export const instant = false;

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lead = await apiGet<LeadDetail>(`/leads/${id}`);

  const reviewEvent = [...lead.events].reverse().find(e => ['REPLY_REVIEW_REQUIRED', 'AUTO_REPLY_FAILED', 'AI_FAILED'].includes(e.type));
  const automaticIds = new Set(lead.events.filter(e => e.type === 'MESSAGE_AUTO_SENT').map(e => e.meta?.messageId));
  const drafts = lead.messages.filter((m) => m.direction === 'OUT' && m.status === 'DRAFT');
  const thread = lead.messages
    .filter((m) => m.status !== 'DRAFT' && m.status !== 'REJECTED')
    .sort((a, b) => +new Date(a.sentAt ?? a.createdAt) - +new Date(b.sentAt ?? b.createdAt));

  return (
    <div className="space-y-4">
      <AutoRefresh seconds={10} />
      <Link href="/leads" className="text-sm text-slate-500 hover:text-slate-900">← All leads</Link>
      <div className="mb-3"></div>
      {lead.intent === 'emergency' && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>Possible emergency.</strong> Contact this patient by phone now
          {lead.phone ? <> at <strong>{lead.phone}</strong></> : null}. Do not wait for an email reply.
        </div>
      )}
      {lead.needsReview && (
        <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <strong>Staff review required.</strong>{' '}
          {reviewEvent?.meta?.reason ?? 'Review this enquiry and its saved reply before sending.'}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="space-y-4 lg:col-span-1">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-start justify-between gap-2">
              <h1 className="text-lg font-semibold">{lead.name}</h1>
              <StatusBadge status={lead.status} />
            </div>
            <dl className="space-y-1 text-sm">
              <div><dt className="inline text-slate-500">Email: </dt><dd className="inline">{lead.email ?? '—'}</dd></div>
              <div><dt className="inline text-slate-500">Phone: </dt><dd className="inline">{lead.phone ?? '—'}</dd></div>
              <div><dt className="inline text-slate-500">Received: </dt><dd className="inline">{formatDateTime(lead.createdAt)}</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <IntentBadge intent={lead.intent} />
              <UrgencyBadge urgency={lead.urgency} />
              {lead.score !== null && <span className="text-sm text-slate-600">score {lead.score}/100</span>}
            </div>
            {lead.summary && <p className="mt-3 text-sm text-slate-700"><span className="font-medium">AI summary:</span> {lead.summary}</p>}
            <div className="mt-4"><StatusActions leadId={lead.id} status={lead.status} /></div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="mb-2 text-sm font-semibold">Follow-ups</h3>
            {lead.followUps.length === 0 ? (
              <p className="text-sm text-slate-500">None scheduled yet. They start after the first reply is sent.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {lead.followUps.map((f) => (
                  <li key={f.id} className="flex justify-between">
                    <span>Step {f.step}</span>
                    <span className="text-slate-500">{f.status.toLowerCase()} · {formatDateTime(f.runAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <details className="rounded-lg border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-semibold">Activity log</summary>
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {lead.events.map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span>{e.type}</span><span className="text-slate-400">{formatDateTime(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          </details>
        </section>

        <section className="space-y-4 lg:col-span-2">
          {drafts.map((d) => (
            <DraftCard reviewReason={d.reviewReason} key={d.id} messageId={d.id} leadName={lead.name} leadEmail={lead.email}
              initialText={d.body.trim() || d.aiDraft || ''} />
          ))}

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold">Conversation</h3>
            <div className="space-y-3">
              <div className="max-w-[85%] rounded-lg bg-slate-100 p-3 text-sm">
                <p className="whitespace-pre-wrap">{lead.message}</p>
                <p className="mt-1 text-xs text-slate-500">{lead.name} · {formatDateTime(lead.createdAt)}</p>
              </div>
              {thread.map((m) => (
                <div key={m.id} className={`max-w-[85%] rounded-lg p-3 text-sm ${m.direction === 'OUT' ? 'ml-auto bg-blue-600 text-white' : 'bg-slate-100'}`}>
                  <p className="whitespace-pre-wrap">{m.body || m.aiDraft}</p>
                  <p className={`mt-1 text-xs ${m.direction === 'OUT' ? 'text-blue-100' : 'text-slate-500'}`}>
                    {m.direction === 'OUT' ? automaticIds.has(m.id) ? 'Clinic · sent automatically' : 'Clinic · sent by staff' : lead.name} · {formatDateTime(m.sentAt ?? m.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <ReplyForm leadId={lead.id} />
        </section>
      </div>
    </div>
  );
}
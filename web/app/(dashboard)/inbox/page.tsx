import { apiGet } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { AutoRefresh } from "@/components/auto-refresh";
import { DismissInboxItem } from "@/components/dismiss-inbox-item";

export const instant = false;
interface InboxData {
  enabled: boolean;
  mailbox: {
    account: string;
    lastSyncAt: string | null;
    lastError: string | null;
  } | null;
  items: {
    id: string;
    sender: string;
    subject: string;
    body: string;
    reason: string | null;
    createdAt: string;
  }[];
}
export default async function InboxPage() {
  const data = await apiGet<InboxData>("/inbox");
  return (
    <div className="space-y-5">
      <AutoRefresh seconds={30} />
      <div>
        <h1 className="text-xl font-semibold">Email inbox</h1>
        <p className="mt-2 text-sm text-slate-600">
          Matched patient replies appear in the lead’s conversation.
          Clinic-related messages that could not be safely matched are listed
          here.
        </p>
      </div>
      <section
        className="rounded-lg border border-slate-200 bg-white p-4"
        aria-label="Gmail sync status"
      >
        <h2 className="font-semibold">
          Gmail sync {data.enabled ? "enabled" : "disabled"}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {data.mailbox?.account ?? "No mailbox connected"}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Last successful sync:{" "}
          {data.mailbox?.lastSyncAt
            ? formatDateTime(data.mailbox.lastSyncAt)
            : "Not synced yet"}
        </p>
        {data.mailbox?.lastError && (
          <p role="alert" className="mt-2 text-sm text-amber-800">
            {data.mailbox.lastError}
          </p>
        )}
        <p className="mt-2 text-sm text-slate-500">
          Sync checks new mail while the API and worker are running. Older inbox
          history is not imported. Attachments stay in Gmail.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Needs manual review</h2>
        {!data.items.length && (
          <p className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-500">
            No unmatched clinic replies.
          </p>
        )}
        {data.items.map((item) => (
          <article
            key={item.id}
            className="space-y-3 rounded-lg border border-amber-200 bg-white p-4"
          >
            <h3 className="font-semibold">{item.subject || "(No subject)"}</h3>
            <p className="break-all text-sm text-slate-600">
              From: {item.sender || "Unknown sender"} ·{" "}
              {formatDateTime(item.createdAt)}
            </p>
            <p className="text-sm text-amber-900">{item.reason}</p>
            <p className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-3 text-sm">
              {item.body ||
                "Open the original message in Gmail to review its content."}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <a
                href="https://mail.google.com/"
                target="_blank"
                rel="noreferrer"
                className="text-sm underline underline-offset-4"
              >
                Review in Gmail
              </a>
              <DismissInboxItem id={item.id} />
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

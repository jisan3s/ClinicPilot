"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiCall } from "@/lib/client-api";
export function DismissInboxItem({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function dismiss() {
    setBusy(true);
    setError(null);
    try {
      await apiCall(`inbox/${id}/dismiss`, "PATCH");
      router.refresh();
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        onClick={dismiss}
        disabled={busy}
        className="min-h-10 rounded border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
      >
        {busy ? "Dismissing…" : "Dismiss from review"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

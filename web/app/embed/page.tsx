import { LeadForm } from "./lead-form";
import { EmbedHeight } from "./embed-height";

export const instant = false;

export default async function EmbedPage({
  searchParams,
}: {
  searchParams: Promise<{ clinic?: string }>;
}) {
  const { clinic } = await searchParams;
  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-semibold">Send us an enquiry</h1>
        <p className="mb-4 text-sm text-slate-500">
          Demo form with synthetic data. Please do not enter real health
          information.
        </p>
        <EmbedHeight
          targetOrigin={
            new URL(process.env.CLINIC_SITE_ORIGIN || "http://localhost:3001")
              .origin
          }
        />
        <LeadForm clinicId={clinic ?? "mintleaf-demo"} />
      </div>
    </main>
  );
}

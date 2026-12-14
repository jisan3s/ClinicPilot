import { LeadForm } from "@/components/lead-form";

export function EnquirySection({ className = "" }: { className?: string }) {
  return (
    <section
      className={`form-section ${className}`}
      id="enquiry"
      aria-label="Send an enquiry"
    >
      <div className="site-form">
        <LeadForm clinicId="mintleaf-demo" />
      </div>
    </section>
  );
}

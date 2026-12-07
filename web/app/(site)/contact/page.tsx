import { clinic, demoNotice } from "@/lib/site/clinic";
import { pageMetadata } from "@/lib/site/metadata";
import { Hours } from "@/components/site/shared";
import { LeadForm } from "@/components/lead-form";
export const metadata = pageMetadata(
  "Contact & appointments",
  "View Mintleaf’s fictional contact details and opening hours, and send a synthetic appointment enquiry through ClinicPilot.",
  "/contact",
);
export default function Contact() {
  return (
    <div className="container section">
      <div className="page-heading">
        <p className="eyebrow">Let’s start a conversation</p>
        <h1>We’re here to listen.</h1>
        <p>
          Ask a question or tell us when you’d like to visit. An enquiry is not
          a confirmed appointment.
        </p>
      </div>
      <div className="contact-grid">
        <div className="contact-info">
          <section>
            <h2>Find Mintleaf</h2>
            <address>
              {clinic.address}
              <br />
              <a href={clinic.phoneHref}>{clinic.phone}</a> (fictional demo
              number)
              <br />
              <a href={`mailto:${clinic.email}`}>{clinic.email}</a>
            </address>
            <p className="small">
              These contact details are fictional and are not monitored.
            </p>
          </section>
          <Hours />
          <section
            className="panel emergency-contact"
            aria-labelledby="emergency-heading"
          >
            <h2 id="emergency-heading">Dental emergency?</h2>
            <p>
              Severe swelling, heavy bleeding or a knocked-out tooth need urgent
              care. Call us or go to the nearest emergency department.
            </p>
            <p>
              <a href={clinic.phoneHref}>{clinic.phone}</a> (fictional demo
              number; for real emergencies, use your local emergency service).
            </p>
          </section>
        </div>
        <section className="form-section" aria-labelledby="enquiry-heading">
          <p className="eyebrow">Your first step</p>
          <h2 id="enquiry-heading">Send an enquiry</h2>
          <p>
            Send us an enquiry. Our team will reply by email, usually within a
            few hours during opening hours.
          </p>
          <p className="demo-notice">{demoNotice}</p>
          <div className="site-form">
            <LeadForm clinicId="mintleaf-demo" />
          </div>
        </section>
      </div>
    </div>
  );
}

import { clinic, clinicpilotUrl, demoNotice } from "@/lib/clinic";
import { pageMetadata } from "@/lib/metadata";
import { Hours } from "@/components/shared";
import { EnquiryFrame } from "@/components/enquiry-frame";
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
        </div>
        <section className="form-section" aria-labelledby="enquiry-heading">
          <p className="eyebrow">Your first step</p>
          <h2 id="enquiry-heading">Send an enquiry</h2>
          <p>
            Send us an enquiry. Our team will reply by email, usually within a
            few hours during opening hours.
          </p>
          <p className="demo-notice">{demoNotice}</p>
          <EnquiryFrame baseUrl={clinicpilotUrl} />
          <p className="small">
            Form not loading?{" "}
            <a href={`${clinicpilotUrl}/embed`}>
              Open the enquiry form in its own page
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}

import Link from "next/link";
import { clinic, demoNotice, hours } from "@/lib/site/clinic";
export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <Link className="logo" href="/">
            Mintleaf Dental
          </Link>
          <p>Thoughtful care. Clear conversations.</p>
          <p className="small">
            A fictional clinic, built for the ClinicPilot demo.
          </p>
        </div>
        <div>
          <h2>Visit & contact</h2>
          <address>
            {clinic.address}
            <br />
            <a href={clinic.phoneHref}>{clinic.phone}</a> (fictional)
            <br />
            <a href={`mailto:${clinic.email}`}>{clinic.email}</a>
          </address>
        </div>
        <div>
          <h2>Opening hours</h2>
          <p>{hours}</p>
          <Link href="/#enquiry">Plan your visit</Link>
        </div>
      </div>
      <div className="container legal">
        <p>{demoNotice}</p>
        <p>
          <Link href="/login">Staff login</Link>
        </p>
        <p>
          © Mintleaf Dental Clinic · Demonstration only. No real dental services
          are provided through this website.
        </p>
      </div>
    </footer>
  );
}

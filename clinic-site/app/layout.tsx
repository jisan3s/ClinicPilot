import type { Metadata } from "next";
import Link from "next/link";
import { clinic, demoNotice, hours, siteUrl } from "@/lib/clinic";
import { EmergencyNotice } from "@/components/shared";
import "./globals.css";

export const metadata: Metadata = { metadataBase: new URL(siteUrl) };
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="header">
          <div className="container header-inner">
            <Link className="logo" href="/" aria-label="Mintleaf Dental home">
              <svg viewBox="0 0 32 32" aria-hidden="true">
                <path
                  d="M26 5C9 3 2 12 8 22c10 6 19-1 18-17Z"
                  fill="currentColor"
                />
                <path d="m6 27 14-14" stroke="#fff" strokeWidth="2" />
              </svg>
              Mintleaf<span>Dental</span>
            </Link>
            <nav aria-label="Main navigation">
              <Link href="/">Home</Link>
              <Link href="/services">Services</Link>
              <Link href="/about">About</Link>
              <Link href="/contact">Contact</Link>
            </nav>
            <Link className="button" href="/contact">
              Book now
            </Link>
          </div>
        </header>
        <EmergencyNotice />
        <main id="main">{children}</main>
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
              <Link href="/contact">Plan your visit</Link>
            </div>
          </div>
          <div className="container legal">
            <p>{demoNotice}</p>
            <p>
              © {new Date().getFullYear()} Mintleaf Dental Clinic ·
              Demonstration only. No real dental services are provided through
              this website.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}

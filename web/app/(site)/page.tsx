import Link from "next/link";
import { Suspense } from "react";
import { AuthAction } from "@/components/site/auth-action";
import { EnquirySection } from "@/components/site/enquiry-section";
import { clinic, siteUrl } from "@/lib/site/clinic";
import { pageMetadata } from "@/lib/site/metadata";
export const metadata = pageMetadata(
  "Dental care, send an enquiry",
  "Send an enquiry to Mintleaf Dental Clinic and view opening hours. Fictional demonstration clinic.",
  "/",
);
export default function Home() {
  const business = {
    "@context": "https://schema.org",
    "@type": ["Dentist", "LocalBusiness"],
    name: clinic.name,
    description:
      "Fictional demo clinic with synthetic data. No real dental services provided.",
    url: siteUrl,
    telephone: "+12025550148",
    email: clinic.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: "12 Mintleaf Lane, Example Quarter",
      addressLocality: "Demo City (fictional)",
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Saturday",
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
        ],
        opens: "09:00",
        closes: "19:00",
      },
    ],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(business).replace(/</g, "\u003c"),
        }}
      />
      <section className="hero container">
        <div>
          <p className="eyebrow">Welcome to Mintleaf Dental Clinic</p>
          <h1>Send an enquiry</h1>
          <p className="hero-copy">
            Send us an enquiry. Our team will reply by email, usually within a
            few hours during opening hours.
          </p>
          <div className="actions">
            <Suspense
              fallback={
                <Link className="button" href="/login">
                  Login
                </Link>
              }
            >
              <AuthAction />
            </Suspense>
          </div>
          <p className="small hero-note">
            A calm conversation is a good place to start.
          </p>
        </div>
        <EnquirySection className="hero-enquiry" />
      </section>
    </>
  );
}

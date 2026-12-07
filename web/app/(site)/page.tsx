import Link from "next/link";
import { Illustration } from "@/components/site/illustration";
import { Cta, Hours, ServiceCards } from "@/components/site/shared";
import { clinic, siteUrl } from "@/lib/site/clinic";
import { pageMetadata } from "@/lib/site/metadata";
export const metadata = pageMetadata(
  "Dental care, at your pace",
  "Meet Mintleaf Dental Clinic: explore our services, prices and opening hours, and send an appointment enquiry. Fictional demonstration clinic.",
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
          <h1>
            Dental care,
            <br />
            at your <em>pace.</em>
          </h1>
          <p className="hero-copy">
            A friendly place to ask questions, understand your options, and take
            the next step in your dental care.
          </p>
          <div className="actions">
            <Link className="button" href="/contact">
              Book an appointment
            </Link>
            <Link className="button secondary" href="/services">
              View services
            </Link>
          </div>
          <p className="small hero-note">
            A calm conversation is a good place to start.
          </p>
        </div>
        <div className="hero-art">
          <Illustration />
          <div className="art-caption">
            <span aria-hidden="true">✧</span> A little care goes a long way.
          </div>
        </div>
      </section>
      <section className="trust" aria-label="Our approach">
        <div className="container trust-grid">
          {[
            ["Clear prices", "Know the starting price before you enquire."],
            ["Room for questions", "We take time to explain your options."],
            ["Care around your day", "Open six days a week."],
          ].map(([title, text]) => (
            <div key={title}>
              <span aria-hidden="true">✓</span>
              <div>
                <h2>{title}</h2>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="section container">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Here for everyday care & more</p>
            <h2>Let’s find your next step.</h2>
          </div>
          <Link className="text-link" href="/services">
            Explore all services
          </Link>
        </div>
        <ServiceCards featured />
      </section>
      <section className="section container split">
        <div>
          <p className="eyebrow">Your visit, made simpler</p>
          <h2>
            Come with questions.
            <br />
            Leave with a plan.
          </h2>
          <p>
            Whether it’s a routine check-up or a conversation about treatment,
            we begin by listening. We’ll talk through the options and any costs
            before you decide.
          </p>
          <Link className="text-link" href="/about">
            Get to know Mintleaf
          </Link>
        </div>
        <Hours />
      </section>
      <section className="stories">
        <div className="container section">
          <p className="eyebrow">Patient stories · fictional examples</p>
          <h2>Small moments that matter.</h2>
          <p>
            These three illustrative stories are made up for this demo; they are
            not patient reviews.
          </p>
          <div className="cards">
            {[
              [
                "Maya",
                "I had a few questions about booking. It was helpful to see the hours and prices in one place.",
              ],
              [
                "Sam",
                "I liked having space to explain what I wanted to ask before a visit.",
              ],
              [
                "Noor",
                "The simple enquiry form made it easy to share my preferred time.",
              ],
            ].map(([name, quote]) => (
              <figure className="card" key={name}>
                <blockquote>“{quote}”</blockquote>
                <figcaption>
                  {name} <span>· Fictional story</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
      <div className="container section">
        <Cta />
      </div>
    </>
  );
}

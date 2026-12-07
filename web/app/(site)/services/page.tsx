import { services, faqs } from "@/lib/site/clinic";
import { pageMetadata } from "@/lib/site/metadata";
import { Cta } from "@/components/site/shared";
export const metadata = pageMetadata(
  "Services & prices",
  "See all five Mintleaf dental services, with the same prices, descriptions and FAQs used by the ClinicPilot demo assistant.",
  "/services",
);
export default function Services() {
  return (
    <div className="container section">
      <div className="page-heading">
        <p className="eyebrow">Care, explained clearly</p>
        <h1>Services & prices</h1>
        <p>
          Start with the details. If you’re unsure which service to ask about,
          our team can help with your enquiry.
        </p>
      </div>
      {[
        "Everyday care",
        "Restorative care",
        "Cosmetic care",
        "Orthodontics",
      ].map((group) => (
        <section className="service-group" key={group}>
          <h2>{group}</h2>
          <div className="service-list">
            {services
              .filter((s) => s.group === group)
              .map((s) => (
                <article className="service-row" key={s.title}>
                  <div>
                    <h3>{s.title}</h3>
                    <p>{s.content}</p>
                  </div>
                  <strong className="price">{s.price}</strong>
                </article>
              ))}
          </div>
        </section>
      ))}
      <section className="faq section">
        <p className="eyebrow">A few useful details</p>
        <h2>Before your visit</h2>
        {faqs.map((faq) => (
          <details key={faq.title}>
            <summary>{faq.title}</summary>
            <p>{faq.content}</p>
          </details>
        ))}
      </section>
      <Cta />
    </div>
  );
}

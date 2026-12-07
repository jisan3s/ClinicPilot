import Link from "next/link";
import { clinic, hours, services } from "@/lib/clinic";

export function Hours() {
  return (
    <div className="hours">
      <p className="eyebrow">A time that works for you</p>
      <h2>Our opening hours</h2>
      <p>{hours}</p>
      <div className="hours-row">
        <span>Saturday – Thursday</span>
        <strong>9:00 AM – 7:00 PM</strong>
      </div>
      <div className="hours-row">
        <span>Friday</span>
        <strong>Closed</strong>
      </div>
      <p className="small">Booking ahead is recommended.</p>
    </div>
  );
}
export function ServiceCards({ featured = false }: { featured?: boolean }) {
  return (
    <div className="cards">
      {(featured ? services.slice(0, 3) : services).map((service) => (
        <article className="card" key={service.title}>
          <span className="service-icon" aria-hidden="true">
            ✧
          </span>
          <p className="eyebrow">{service.group}</p>
          <h3>{service.title}</h3>
          <p>{service.content}</p>
          <p className="price">{service.price}</p>
        </article>
      ))}
    </div>
  );
}
export function Cta() {
  return (
    <section className="cta">
      <div>
        <p className="eyebrow">Let’s talk about your next visit</p>
        <h2>A little time for your dental care.</h2>
        <p>
          Have a question or a preferred appointment time? Send our team a note.
        </p>
      </div>
      <Link className="button light" href="/contact">
        Book an appointment
      </Link>
    </section>
  );
}
export function EmergencyNotice() {
  return (
    <aside className="emergency" aria-label="Dental emergency">
      <div className="container">
        <strong>Dental emergency?</strong> Severe swelling, heavy bleeding or a
        knocked-out tooth need urgent care. Call the number below or go to the
        nearest emergency department.{" "}
        <a href={clinic.phoneHref}>{clinic.phone}</a>
        <span className="small">
          {" "}
          (fictional demo number; for real emergencies, use your local emergency
          service)
        </span>
      </div>
    </aside>
  );
}

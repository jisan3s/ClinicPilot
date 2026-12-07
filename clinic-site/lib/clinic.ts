// Service descriptions, hours and FAQs copied verbatim from api/prisma/seed.ts.
// e2e/site.spec.ts checks this data against the seed to catch future drift.
export const services = [
  {
    type: "SERVICE",
    title: "Check-up and cleaning",
    content:
      "Routine exam and professional cleaning. Price: $60. Duration: 45 minutes.",
    price: "$60",
    group: "Everyday care",
  },
  {
    type: "SERVICE",
    title: "Teeth whitening",
    content: "In-clinic whitening session. Price: $180. Duration: 60 minutes.",
    price: "$180",
    group: "Cosmetic care",
  },
  {
    type: "SERVICE",
    title: "Dental filling",
    content:
      "Tooth-colored filling. Price from $90 per tooth, depending on size.",
    price: "From $90 per tooth",
    group: "Restorative care",
  },
  {
    type: "SERVICE",
    title: "Braces consultation",
    content: "Orthodontic assessment and treatment options. Consultation: $40.",
    price: "$40",
    group: "Orthodontics",
  },
  {
    type: "SERVICE",
    title: "Root canal",
    content:
      "Root canal treatment. Price from $250. A dentist must examine the tooth first.",
    price: "From $250",
    group: "Restorative care",
  },
] as const;
export const hours =
  "Saturday to Thursday, 9:00 AM to 7:00 PM. Closed on Friday.";
export const faqs = [
  {
    type: "FAQ",
    title: "Do you accept walk-ins?",
    content: "Yes, subject to availability. Booking ahead is recommended.",
  },
  {
    type: "FAQ",
    title: "What payment methods do you accept?",
    content: "Cash, card and mobile payment.",
  },
  {
    type: "FAQ",
    title: "Is there parking?",
    content: "Yes, free parking is available next to the clinic.",
  },
  {
    type: "FAQ",
    title: "What if I have severe pain or bleeding?",
    content:
      "Call the clinic emergency line immediately or visit the nearest emergency department. Do not wait for an online reply.",
  },
] as const;
export const clinic = {
  name: "Mintleaf Dental Clinic",
  address: "12 Mintleaf Lane, Example Quarter, Demo City (fictional address)",
  phone: "+1 (202) 555-0148",
  phoneHref: "tel:+12025550148",
  email: "hello@mintleaf.example.com",
};
export const demoNotice =
  "Demo website with fictional clinic and synthetic data. Do not enter real personal or medical information.";
export const siteUrl = new URL(
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001",
).origin;
export const clinicpilotUrl = (
  process.env.NEXT_PUBLIC_CLINICPILOT_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

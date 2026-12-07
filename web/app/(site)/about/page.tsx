import { Cta } from "@/components/site/shared";
import { pageMetadata } from "@/lib/site/metadata";
export const metadata = pageMetadata(
  "About our clinic",
  "Get to know the story, approach to care and fictional dental team behind the Mintleaf Dental Clinic demonstration.",
  "/about",
);
const team = [
  {
    name: "Dr. Lena Fernwick",
    role: "General dentist",
    bio: "Lena’s fictional role focuses on routine dental visits and helping people understand the steps in their care.",
  },
  {
    name: "Dr. Arun Mossvale",
    role: "Restorative dentist",
    bio: "Arun’s fictional role includes conversations about fillings and root canal treatment, with time for questions.",
  },
  {
    name: "Dr. Tessa Willowmere",
    role: "Dentist · orthodontic consultations",
    bio: "Tessa’s fictional role is to discuss alignment concerns and explain what an orthodontic assessment involves.",
  },
];
export default function About() {
  return (
    <div className="container section">
      <div className="page-heading">
        <p className="eyebrow">A welcoming place to begin</p>
        <h1>
          A little more human.
          <br />A little more Mintleaf.
        </h1>
        <p>
          Mintleaf is our idea of a neighbourhood dental clinic: approachable,
          unhurried and clear about the details.
        </p>
      </div>
      <section className="split about-story">
        <div>
          <h2>Our story</h2>
          <p>
            This fictional clinic was created to show how a small dental team
            could make the first conversation easier. From finding a price to
            asking about an appointment, we wanted each step to feel
            straightforward.
          </p>
          <p>
            The clinic, its team and its stories are all invented for this
            demonstration.
          </p>
        </div>
        <div className="panel">
          <h2>How we approach care</h2>
          <ul className="care-list">
            <li>
              <strong>Listen first.</strong> Make room for your questions and
              preferences.
            </li>
            <li>
              <strong>Explain the options.</strong> Talk through the proposed
              next steps in everyday language.
            </li>
            <li>
              <strong>Keep you involved.</strong> Discuss costs and timing
              before a decision.
            </li>
          </ul>
        </div>
      </section>
      <section className="section">
        <p className="eyebrow">Meet our imagined team</p>
        <h2>People behind the conversation.</h2>
        <p>
          All three dentists below are fictional characters, not real
          practitioners.
        </p>
        <div className="cards">
          {team.map((person) => (
            <article className="card team-card" key={person.name}>
              <div className="initials" aria-hidden="true">
                {person.name
                  .split(" ")
                  .slice(1)
                  .map((n) => n[0])
                  .join("")}
              </div>
              <h3>{person.name}</h3>
              <p className="role">{person.role}</p>
              <p>{person.bio}</p>
              <p className="small">Fictional team member</p>
            </article>
          ))}
        </div>
      </section>
      <Cta />
    </div>
  );
}

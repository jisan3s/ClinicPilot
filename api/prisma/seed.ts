import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();
const CLINIC_ID = 'mintleaf-demo';

async function main() {
  const clinic = await prisma.clinic.upsert({
    where: { id: CLINIC_ID },
    update: {},
    create: { id: CLINIC_ID, name: 'Mintleaf Dental Clinic' },
  });

  const passwordHash = await bcrypt.hash('Demo1234!', 10);
  await prisma.user.upsert({
    where: { email: 'owner@mintleaf.test' },
    update: {},
    create: {
      clinicId: clinic.id,
      email: 'owner@mintleaf.test',
      passwordHash,
      role: 'OWNER',
    },
  });

  await prisma.knowledgeItem.deleteMany({ where: { clinicId: clinic.id } });
  await prisma.knowledgeItem.createMany({
    data: [
      { clinicId: clinic.id, type: 'SERVICE', title: 'Check-up and cleaning', content: 'Routine exam and professional cleaning. Price: $60. Duration: 45 minutes.' },
      { clinicId: clinic.id, type: 'SERVICE', title: 'Teeth whitening', content: 'In-clinic whitening session. Price: $180. Duration: 60 minutes.' },
      { clinicId: clinic.id, type: 'SERVICE', title: 'Dental filling', content: 'Tooth-colored filling. Price from $90 per tooth, depending on size.' },
      { clinicId: clinic.id, type: 'SERVICE', title: 'Braces consultation', content: 'Orthodontic assessment and treatment options. Consultation: $40.' },
      { clinicId: clinic.id, type: 'SERVICE', title: 'Root canal', content: 'Root canal treatment. Price from $250. A dentist must examine the tooth first.' },
      { clinicId: clinic.id, type: 'HOURS', title: 'Opening hours', content: 'Saturday to Thursday, 9:00 AM to 7:00 PM. Closed on Friday.' },
      { clinicId: clinic.id, type: 'FAQ', title: 'Do you accept walk-ins?', content: 'Yes, subject to availability. Booking ahead is recommended.' },
      { clinicId: clinic.id, type: 'FAQ', title: 'What payment methods do you accept?', content: 'Cash, card and mobile payment.' },
      { clinicId: clinic.id, type: 'FAQ', title: 'Is there parking?', content: 'Yes, free parking is available next to the clinic.' },
      { clinicId: clinic.id, type: 'FAQ', title: 'What if I have severe pain or bleeding?', content: 'Call the clinic emergency line immediately or visit the nearest emergency department. Do not wait for an online reply.' },
    ],
  });

  console.log('Seeded:', clinic.name);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
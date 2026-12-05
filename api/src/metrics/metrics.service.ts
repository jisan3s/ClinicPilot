import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MetricsService {
  constructor(private readonly db: PrismaService) {}

  async get(clinicId: string, days: number) {
    const since = new Date(Date.now() - days * 86_400_000);
    const inPeriod = { clinicId, createdAt: { gte: since } };

    const [
      leadsInPeriod,
      notSpam,
      booked,
      byStatusRaw,
      cost,
      awaitingApproval,
      needsReview,
      openEmergencies,
      firstSent,
    ] = await Promise.all([
      this.db.lead.count({ where: inPeriod }),
      this.db.lead.count({
        where: { ...inPeriod, OR: [{ intent: null }, { intent: { not: 'spam' } }] },
      }),
      this.db.lead.count({ where: { ...inPeriod, status: 'BOOKED' } }),
      this.db.lead.groupBy({ by: ['status'], where: inPeriod, _count: { _all: true } }),
      this.db.lead.aggregate({ where: inPeriod, _sum: { aiCostUsd: true } }),
      this.db.message.count({ where: { direction: 'OUT', status: 'DRAFT', lead: { clinicId } } }),
      this.db.lead.count({ where: { clinicId, needsReview: true } }),
      this.db.lead.count({
        where: { clinicId, intent: 'emergency', status: { in: ['NEW', 'CONTACTED'] } },
      }),
      this.db.message.groupBy({
        by: ['leadId'],
        where: {
          direction: 'OUT',
          status: 'SENT',
          sentAt: { not: null },
          lead: inPeriod,
        },
        _min: { sentAt: true },
      }),
    ]);

    // Average time from enquiry to first sent reply.
    let avgFirstResponseMinutes: number | null = null;
    if (firstSent.length > 0) {
      const leads = await this.db.lead.findMany({
        where: { id: { in: firstSent.map((f) => f.leadId) } },
        select: { id: true, createdAt: true },
      });
      const created = new Map(leads.map((l) => [l.id, l.createdAt.getTime()]));
      const minutes = firstSent.flatMap((f) => {
        const c = created.get(f.leadId);
        const s = f._min.sentAt;
        return c !== undefined && s ? [(s.getTime() - c) / 60_000] : [];
      });
      if (minutes.length) {
        avgFirstResponseMinutes = minutes.reduce((a, b) => a + b, 0) / minutes.length;
      }
    }

    const byStatus = { NEW: 0, CONTACTED: 0, BOOKED: 0, LOST: 0 };
    for (const row of byStatusRaw) byStatus[row.status] = row._count._all;

    return {
      days,
      leadsInPeriod,
      booked,
      bookingRate: notSpam > 0 ? booked / notSpam : null,
      avgFirstResponseMinutes,
      aiCostUsd: cost._sum.aiCostUsd ?? 0,
      awaitingApproval,
      needsReview,
      openEmergencies,
      byStatus,
    };
  }
}
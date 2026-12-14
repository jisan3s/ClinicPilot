export type LeadStatus = 'NEW' | 'CONTACTED' | 'BOOKED' | 'LOST';

export interface Lead {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  message: string;
  source: string;
  status: LeadStatus;
  intent: string | null;
  urgency: string | null;
  score: number | null;
  summary: string | null;
  aiCostUsd: number | null;
  needsReview: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  reviewReason?: string | null;
  replyToId?: string | null;
  leadId: string;
  direction: 'IN' | 'OUT';
  body: string;
  aiDraft: string | null;
  status: 'DRAFT' | 'APPROVED' | 'SENT' | 'REJECTED';
  sentAt: string | null;
  createdAt: string;
}

export interface FollowUp {
  id: string;
  step: number;
  runAt: string;
  status: 'PENDING' | 'SENT' | 'SKIPPED';
}

export interface LeadEvent {
  id: string;
  meta?: { reason?: string; messageId?: string };
  type: string;
  createdAt: string;
}

export interface LeadDetail extends Lead {
  messages: Message[];
  followUps: FollowUp[];
  events: LeadEvent[];
}

export interface Metrics {
  days: number;
  leadsInPeriod: number;
  booked: number;
  bookingRate: number | null;
  avgFirstResponseMinutes: number | null;
  aiCostUsd: number;
  awaitingApproval: number;
  needsReview: number;
  openEmergencies: number;
  byStatus: Record<LeadStatus, number>;
}
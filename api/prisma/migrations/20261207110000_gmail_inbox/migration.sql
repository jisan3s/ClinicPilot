ALTER TABLE "Message"
  ADD COLUMN "emailMessageId" TEXT,
  ADD COLUMN "emailSubject" TEXT,
  ADD COLUMN "inReplyToEmailId" TEXT,
  ADD COLUMN "replyToId" TEXT,
  ADD COLUMN "autoSendEligible" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "reviewReason" TEXT;
CREATE UNIQUE INDEX "Message_emailMessageId_key" ON "Message"("emailMessageId");
CREATE UNIQUE INDEX "Message_replyToId_key" ON "Message"("replyToId");
ALTER TABLE "Message" ADD CONSTRAINT "Message_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TYPE "InboxStatus" AS ENUM ('MATCHED', 'REVIEW', 'DISMISSED');
CREATE TABLE "GmailMailbox" (
  "account" TEXT NOT NULL PRIMARY KEY,
  "clinicId" TEXT NOT NULL,
  "uidValidity" TEXT,
  "lastUid" BIGINT NOT NULL DEFAULT 0,
  "lastSyncAt" TIMESTAMP(3),
  "lastError" TEXT,
  "lockToken" TEXT,
  "lockedUntil" TIMESTAMP(3),
  CONSTRAINT "GmailMailbox_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "InboxItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "account" TEXT NOT NULL,
  "clinicId" TEXT NOT NULL,
  "uidValidity" TEXT NOT NULL,
  "uid" BIGINT NOT NULL,
  "emailMessageId" TEXT,
  "sender" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "reason" TEXT,
  "status" "InboxStatus" NOT NULL,
  "leadId" TEXT,
  "incomingMessageId" TEXT,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InboxItem_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InboxItem_account_uidValidity_uid_key" ON "InboxItem"("account", "uidValidity", "uid");
CREATE UNIQUE INDEX "InboxItem_account_emailMessageId_key" ON "InboxItem"("account", "emailMessageId");
CREATE UNIQUE INDEX "InboxItem_incomingMessageId_key" ON "InboxItem"("incomingMessageId");
CREATE INDEX "InboxItem_clinicId_status_createdAt_idx" ON "InboxItem"("clinicId", "status", "createdAt");

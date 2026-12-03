-- Notification naik jadi entity mandiri — ERP ternyata punya export Notification TERPISAH
-- dari export Work Order (26 kolom vs 36 kolom), lengkap dengan status & deskripsi sendiri.
-- Lihat NotificationImportService & catatan di schema.prisma model Notification.
-- Semua kolom baru NULLABLE / punya default — non-destructive, baris Notification lama
-- (hasil stub dari import Work Order sebelum fitur ini) tetap valid, cuma field barunya
-- kosong sampai di-reimport dari export Notification ERP.

-- CreateEnum
CREATE TYPE "NotificationLifecycleStage" AS ENUM ('IN_PROCESS', 'COMPLETED');

-- AlterTable: default IN_PROCESS aman untuk baris lama (stub tanpa status asli) — bukan
-- tebakan, baris itu akan ter-update begitu file Notification ERP di-import.
ALTER TABLE "notifications" ADD COLUMN "lifecycle_stage" "NotificationLifecycleStage" NOT NULL DEFAULT 'IN_PROCESS';
ALTER TABLE "notifications" ADD COLUMN "notif_type" VARCHAR(10);
ALTER TABLE "notifications" ADD COLUMN "notif_date" DATE;
ALTER TABLE "notifications" ADD COLUMN "description" VARCHAR(255);
ALTER TABLE "notifications" ADD COLUMN "user_status" VARCHAR(100);
ALTER TABLE "notifications" ADD COLUMN "system_status" VARCHAR(150);
ALTER TABLE "notifications" ADD COLUMN "reported_by" VARCHAR(50);
ALTER TABLE "notifications" ADD COLUMN "priority" VARCHAR(10);

-- CreateIndex
CREATE INDEX "notifications_lifecycle_stage_idx" ON "notifications"("lifecycle_stage");

-- AlterEnum: sumber import baru — lihat NotificationImportService (entityType=NOTIFICATION).
ALTER TYPE "ImportEntityType" ADD VALUE IF NOT EXISTS 'NOTIFICATION';

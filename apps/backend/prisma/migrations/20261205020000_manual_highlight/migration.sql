-- Entry Highlight MANUAL — mengakomodasi pekerjaan yang di-highlight tapi BUKAN berasal dari
-- 3 sumber otomatis (CorrectiveMaintenance/PmPeriodExecution/WorkOrder.isHighlighted). Lihat
-- model ManualHighlight di schema.prisma & HighlightsService yang menggabungkan ke-4 sumber ini.

-- Postgres >= 12 mengizinkan ADD VALUE di dalam transaksi selama nilai barunya belum dipakai
-- di migration yang sama (pola sama dengan 20261103000000_work_order_notification).
-- Nilai 'HIGHLIGHT' TIDAK dipakai di statement manapun pada migration ini — baris
-- role_permissions yang memakainya ada di migration terpisah berikutnya
-- (20261205020100_grant_highlight_permissions).
ALTER TYPE "PermissionModule" ADD VALUE IF NOT EXISTS 'HIGHLIGHT';

-- CreateEnum
CREATE TYPE "ManualHighlightStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "manual_highlights" (
    "id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" VARCHAR(1000),
    "date" DATE,
    "status" "ManualHighlightStatus" NOT NULL DEFAULT 'OPEN',
    "equipment_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "manual_highlights_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "manual_highlights_equipment_id_idx" ON "manual_highlights"("equipment_id");
CREATE INDEX "manual_highlights_status_idx" ON "manual_highlights"("status");
CREATE INDEX "manual_highlights_created_by_id_idx" ON "manual_highlights"("created_by_id");

-- AddForeignKey
-- Semua FK opsional (equipment) di-set SET NULL; created_by_id WAJIB (NOT NULL), restrict
-- (konsisten dengan createdById di CorrectiveMaintenance — User tidak boleh dihapus hard
-- selama masih jadi pembuat record, hanya soft-delete via deletedAt).
ALTER TABLE "manual_highlights" ADD CONSTRAINT "manual_highlights_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "manual_highlights" ADD CONSTRAINT "manual_highlights_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

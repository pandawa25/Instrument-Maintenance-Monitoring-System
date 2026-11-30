-- Fitur: Import ESPK "commit meski belum lengkap" (30 Nov 2026).
-- Baris hasil import yang Tag Number/teknisi/failure category-nya belum bisa di-resolve
-- otomatis TETAP di-commit ke corrective_maintenance (sebelumnya diblok sebagai ERROR),
-- ditandai needs_review = true untuk dilengkapi/dihubungkan belakangan lewat edit biasa
-- (kayak pola "Antrian Belum Terhubung" di modul Work Order).

-- Relaxing NOT NULL: record hasil input manual tetap WAJIB isi field ini (divalidasi di
-- CreateMaintenanceDto/MaintenanceService), nullability ini hanya untuk mengakomodasi
-- jalur import.
ALTER TABLE "corrective_maintenance" ALTER COLUMN "equipment_id" DROP NOT NULL;
ALTER TABLE "corrective_maintenance" ALTER COLUMN "area_id" DROP NOT NULL;
ALTER TABLE "corrective_maintenance" ALTER COLUMN "technician_id" DROP NOT NULL;
ALTER TABLE "corrective_maintenance" ALTER COLUMN "failure_category" DROP NOT NULL;

ALTER TABLE "corrective_maintenance" ADD COLUMN "needs_review" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "corrective_maintenance_needs_review_idx" ON "corrective_maintenance"("needs_review");

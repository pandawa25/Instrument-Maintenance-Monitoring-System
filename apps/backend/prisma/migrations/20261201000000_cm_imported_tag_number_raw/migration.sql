-- Fallback tampilan "Tag Number" untuk baris Corrective Maintenance hasil Import ESPK yang
-- equipment-nya belum berhasil dihubungkan (needs_review = true, lihat migrasi
-- 20261130030000_cm_needs_review) — equipment_id NULL berarti tidak ada relasi sama sekali
-- ke tabel equipment, jadi Tag Number ASLI dari file ESPK disimpan apa adanya di kolom ini
-- supaya tetap bisa ditampilkan di List/Detail/Excel export/Dashboard sampai dihubungkan
-- manual lewat edit (MaintenanceImportService.commitBatch()).

ALTER TABLE "corrective_maintenance" ADD COLUMN "imported_tag_number_raw" VARCHAR(100);

-- Program mode PER_PERIOD (lihat migration 20261204100000_pm_program_equipment_scope_mode)
-- butuh rentang tahun kontrak yang DITENTUKAN USER sendiri (mis. 2024-2028), bukan dihitung
-- otomatis dari tanggal hari ini — supaya dashboard "Cakupan Tahunan" hanya menampilkan
-- pilihan tahun yang relevan dengan durasi kontrak Program tsb.
-- Nullable & additive — Program lama (mode FULL) tidak mengisi kolom ini sama sekali.

-- AlterTable
ALTER TABLE "pm_programs" ADD COLUMN "coverage_start_year" INTEGER;
ALTER TABLE "pm_programs" ADD COLUMN "coverage_end_year" INTEGER;

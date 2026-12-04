-- Mendukung PM Program dengan ~3900 equipment yang dikerjakan rotasi tahunan (subset
-- equipment BERBEDA tiap Periode kuartalan, bukan daftar yang sama disalin ke semua
-- Periode). Lihat diskusi desain 2026-12-04: Opsi A — satu Program = "pool" equipment
-- master, tiap Periode pilih subset sendiri — TANPA mengganggu Program yang sudah ada.
--
-- equipment_scope_mode default 'FULL' untuk SEMUA baris (lama & baru):
--   - FULL       = perilaku saat ini, tidak berubah. equipment Program = equipment tiap
--                  Periode (auto-sync tetap jalan seperti sebelumnya).
--   - PER_PERIOD = equipment Program jadi pool master. Auto-sync (syncPeriodEquipment)
--                  TIDAK dijalankan untuk mode ini — tiap Periode mengirim equipmentIds
--                  sendiri saat dibuat (lihat PmPeriodsService.createPeriod()).
-- Non-destructive — tidak ada baris pm_programs yang datanya berubah oleh migration ini.

-- CreateEnum
CREATE TYPE "PmEquipmentScopeMode" AS ENUM ('FULL', 'PER_PERIOD');

-- AlterTable
ALTER TABLE "pm_programs" ADD COLUMN "equipment_scope_mode" "PmEquipmentScopeMode" NOT NULL DEFAULT 'FULL';

-- ImportEntityType: tambah 1 nilai (additive only, tidak menyentuh data lama).
-- Dipakai fitur Import ESPK (Corrective Maintenance) — reuse ImportBatch/ImportBatchRow
-- yang sama dengan Bulk Upload Equipment & Import Work Order SAP, bukan tabel baru.
ALTER TYPE "ImportEntityType" ADD VALUE IF NOT EXISTS 'CORRECTIVE_MAINTENANCE';

-- Jejak audit opsional: batch Import ESPK yang membuat record CM ini (NULL = input manual).
ALTER TABLE "corrective_maintenance" ADD COLUMN "import_batch_id" UUID;
ALTER TABLE "corrective_maintenance" ADD CONSTRAINT "corrective_maintenance_import_batch_id_fkey"
  FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "corrective_maintenance_import_batch_id_idx" ON "corrective_maintenance"("import_batch_id");

-- Axis kondisi fisik/fungsional equipment, terpisah dari Equipment.status (ACTIVE/
-- STANDBY/OUT_OF_SERVICE). Dipakai Instrument Readiness Dashboard.
CREATE TYPE "ConditionStatus" AS ENUM ('GOOD', 'MAINTENANCE_REQUIRED', 'OUT_OF_SPECIFICATION');

ALTER TABLE "equipment"
  ADD COLUMN "condition_status" "ConditionStatus" NOT NULL DEFAULT 'GOOD',
  ADD COLUMN "condition_note" VARCHAR(500);

CREATE INDEX "equipment_condition_status_idx" ON "equipment"("condition_status");

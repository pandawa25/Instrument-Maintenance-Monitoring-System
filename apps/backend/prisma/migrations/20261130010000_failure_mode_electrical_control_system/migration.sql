-- FailureMode: tambah 8 nilai (hanya menambah — data lama tidak tersentuh). Sebelumnya
-- daftar ini cuma mencakup gejala fisik instrumen lapangan (no output, erratic, drift,
-- stuck, leakage, plugged, spurious, communication loss) — tidak ada yang representatif
-- untuk kegagalan Electrical atau Control System (DCS/PLC/SIS). Lihat catatan di
-- schema.prisma dan FAILURE_MODE_BY_CATEGORY di frontend untuk pemetaan per kategori.
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'POWER_SUPPLY_FAULT';
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'SHORT_OPEN_CIRCUIT';
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'GROUNDING_FAULT';
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'OVERHEATING';
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'EMI_INTERFERENCE';
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'IO_CPU_FAULT';
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'SOFTWARE_LOGIC_ERROR';
ALTER TYPE "FailureMode" ADD VALUE IF NOT EXISTS 'WEAR_CORROSION';

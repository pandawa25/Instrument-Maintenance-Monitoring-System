-- AlterEnum: tambah IN_PROGRESS & CANCELLED ke PmExecutionStatus (sebelumnya hanya
-- PENDING/COMPLETED). Additive — baris lama (semua PENDING/COMPLETED) tidak terdampak.
-- Lihat catatan desain di schema.prisma PmExecutionStatus.
ALTER TYPE "PmExecutionStatus" ADD VALUE 'IN_PROGRESS';
ALTER TYPE "PmExecutionStatus" ADD VALUE 'CANCELLED';

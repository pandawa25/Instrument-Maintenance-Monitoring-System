import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ImportBatchStatus, ImportEntityType, ImportMode, ImportRowAction, ImportRowSeverity, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface NewImportRow {
  rowNumber: number;
  payload: Prisma.InputJsonValue;
  severity: ImportRowSeverity;
  messages: string[];
  // Hanya terisi untuk batch mode UPDATE_OR_CREATE — lihat EquipmentBulkUploadService.validateRow().
  action?: ImportRowAction;
  targetEquipmentId?: string;
}

const ROW_INSERT_CHUNK_SIZE = 500;

/**
 * Satu-satunya tempat yang bicara langsung ke Prisma untuk domain Import Batch.
 * Mengikuti pola yang sama dengan EquipmentRepository/AreasRepository.
 */
@Injectable()
export class ImportBatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Simpan hasil preview: satu row ImportBatch + semua ImportBatchRow-nya, dalam satu
   * transaksi (kalau baris sampai 1000, insert row di-chunk 500 per createMany).
   * id di-generate manual (randomUUID) — lihat catatan di EquipmentRepository soal
   * @default(uuid()) Prisma untuk createMany.
   */
  async createBatchWithRows(params: {
    entityType: ImportEntityType;
    mode?: ImportMode;
    filename: string;
    fileChecksum: string;
    createdById: string;
    expiresAt: Date;
    rows: NewImportRow[];
  }) {
    const batchId = randomUUID();
    const okRows = params.rows.filter((r) => r.severity === 'OK').length;
    const warningRows = params.rows.filter((r) => r.severity === 'WARNING').length;
    const errorRows = params.rows.filter((r) => r.severity === 'ERROR').length;

    return this.prisma.$transaction(
      async (tx: any) => {
        const batch = await tx.importBatch.create({
          data: {
            id: batchId,
            entityType: params.entityType,
            mode: params.mode,
            filename: params.filename,
            fileChecksum: params.fileChecksum,
            totalRows: params.rows.length,
            okRows,
            warningRows,
            errorRows,
            createdById: params.createdById,
            expiresAt: params.expiresAt,
          },
        });

        for (let i = 0; i < params.rows.length; i += ROW_INSERT_CHUNK_SIZE) {
          const chunk = params.rows.slice(i, i + ROW_INSERT_CHUNK_SIZE).map((r) => ({
            id: randomUUID(),
            batchId,
            rowNumber: r.rowNumber,
            payload: r.payload,
            severity: r.severity,
            messages: r.messages,
            action: r.action,
            targetEquipmentId: r.targetEquipmentId,
          }));
          await tx.importBatchRow.createMany({ data: chunk });
        }

        return batch;
      },
      { timeout: 30_000 },
    );
  }

  /**
   * Hitung jumlah baris per action (CREATE/UPDATE/NO_CHANGE) di antara baris yang BENAR-BENAR
   * akan diproses saat commit (OK+WARNING, bukan ERROR) — dipakai untuk ringkasan preview &
   * ditampilkan ulang di getBatch(). Baris lama (action null, dari sebelum fitur upsert ada,
   * atau batch mode CREATE_ONLY) dihitung sebagai CREATE.
   */
  async countActionsForCommittableRows(batchId: string) {
    const grouped = await this.prisma.importBatchRow.groupBy({
      by: ['action'],
      where: { batchId, deletedAt: null, severity: { in: ['OK', 'WARNING'] } },
      _count: { _all: true },
    });

    const counts = { createRows: 0, updateRows: 0, noChangeRows: 0 };
    for (const g of grouped as { action: ImportRowAction | null; _count: { _all: number } }[]) {
      if (g.action === 'UPDATE') counts.updateRows += g._count._all;
      else if (g.action === 'NO_CHANGE') counts.noChangeRows += g._count._all;
      else counts.createRows += g._count._all; // null (legacy) atau 'CREATE'
    }
    return counts;
  }

  findBatchById(id: string) {
    return this.prisma.importBatch.findFirst({ where: { id, deletedAt: null } });
  }

  async findRows(batchId: string, opts: { severity?: ImportRowSeverity; skip: number; take: number }) {
    const where: Prisma.ImportBatchRowWhereInput = {
      batchId,
      deletedAt: null,
      ...(opts.severity ? { severity: opts.severity } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.importBatchRow.findMany({
        where,
        skip: opts.skip,
        take: opts.take,
        orderBy: { rowNumber: 'asc' },
      }),
      this.prisma.importBatchRow.count({ where }),
    ]);

    return { rows, total };
  }

  /** Baris yang benar-benar akan di-insert saat commit: OK + WARNING (bukan ERROR). */
  findCommittableRows(batchId: string) {
    return this.prisma.importBatchRow.findMany({
      where: { batchId, deletedAt: null, severity: { in: ['OK', 'WARNING'] } },
      orderBy: { rowNumber: 'asc' },
    });
  }

  updateStatus(batchId: string, status: ImportBatchStatus, committedAt?: Date) {
    return this.prisma.importBatch.update({
      where: { id: batchId },
      data: { status, ...(committedAt ? { committedAt } : {}) },
    });
  }

  /**
   * Satu baris tertentu di satu batch — dipakai Import ESPK (Corrective Maintenance) untuk
   * layar review: user melengkapi equipmentId/technicianId/failureCategory yang belum terisi
   * (lihat MaintenanceImportService.updateRow()). Generik, bisa dipakai modul import lain juga.
   */
  findRow(batchId: string, rowNumber: number) {
    return this.prisma.importBatchRow.findFirst({ where: { batchId, rowNumber, deletedAt: null } });
  }

  /**
   * Update payload+severity+messages SATU baris, lalu recompute okRows/warningRows/errorRows
   * di ImportBatch induknya dari kondisi SEMUA baris terkini (bukan cuma +/-1, supaya tidak
   * drift kalau ada bug di caller) — 1 transaksi supaya baris & counter selalu konsisten.
   */
  async updateRowAndRecount(
    batchId: string,
    rowNumber: number,
    data: { payload: Prisma.InputJsonValue; severity: ImportRowSeverity; messages: string[] },
  ) {
    return this.prisma.$transaction(async (tx: any) => {
      const row = await tx.importBatchRow.update({
        where: { batchId_rowNumber: { batchId, rowNumber } },
        data: { payload: data.payload, severity: data.severity, messages: data.messages },
      });

      const grouped: { severity: ImportRowSeverity; _count: { _all: number } }[] = await tx.importBatchRow.groupBy({
        by: ['severity'],
        where: { batchId, deletedAt: null },
        _count: { _all: true },
      });
      const counts = { OK: 0, WARNING: 0, ERROR: 0 } as Record<ImportRowSeverity, number>;
      for (const g of grouped) counts[g.severity] = g._count._all;

      const batch = await tx.importBatch.update({
        where: { id: batchId },
        data: { okRows: counts.OK, warningRows: counts.WARNING, errorRows: counts.ERROR },
      });

      return { row, batch };
    });
  }

  /**
   * Batch COMMITTED paling baru untuk satu entityType — dasar info "Data terakhir diupdate ..."
   * di halaman list (dipakai Work Order; generik, bisa dipakai modul lain yang pakai ImportBatch
   * juga). null kalau belum pernah ada commit sama sekali.
   */
  findLatestCommitted(entityType: ImportEntityType) {
    return this.prisma.importBatch.findFirst({
      where: { entityType, status: 'COMMITTED', deletedAt: null },
      orderBy: { committedAt: 'desc' },
      // id disertakan supaya caller bisa query lanjutan per-batch (mis. rentang tanggal data
      // yang di-insert batch ini — lihat MaintenanceImportService.getLastImportInfo()).
      select: { id: true, committedAt: true, filename: true, totalRows: true, okRows: true, warningRows: true, errorRows: true },
    });
  }
}

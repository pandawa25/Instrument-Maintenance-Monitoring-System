import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdatePmPeriodExecutionDto } from './dto/update-pm-period-execution.dto';
import { QueryPmPeriodExecutionDto } from './dto/query-pm-period-execution.dto';

// Update checklist berjalan sequential (satu updateMany per item); default timeout
// interactive transaction Prisma hanya 5 detik (P2028) sehingga checklist panjang rawan gagal.
const UPDATE_EXECUTION_TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 };

// Include untuk list flat "Aktivitas PM" (findMany) — cukup untuk 1 baris tabel, BEDA
// dari include di findById() yang untuk halaman detail (butuh checklistResults dsb).
const FLAT_LIST_INCLUDE = {
  equipment: {
    select: { id: true, tagNumber: true, service: true, area: { select: { id: true, areaCode: true, areaName: true } } },
  },
  pmPeriod: {
    select: {
      id: true,
      periodNumber: true,
      plannedDate: true,
      pmProgram: { select: { id: true, name: true, vendor: { select: { id: true, name: true } } } },
    },
  },
} satisfies Prisma.PmPeriodExecutionInclude;

// sortBy 'plannedDate' sebenarnya kolom di relasi PmPeriod (bukan langsung di
// PmPeriodExecution), jadi tidak bisa pakai buildSafeOrderBy generik (flat key saja) —
// map manual ke bentuk nested orderBy Prisma. Whitelist 2 opsi, fallback diam-diam ke
// plannedDate kalau sortBy tidak dikenal (pola sama dengan buildSafeOrderBy).
function buildFlatOrderBy(
  sortBy: string | undefined,
  sortOrder: 'asc' | 'desc',
): Prisma.PmPeriodExecutionOrderByWithRelationInput {
  if (sortBy === 'executionDate') {
    return { executionDate: sortOrder };
  }
  return { pmPeriod: { plannedDate: sortOrder } };
}

@Injectable()
export class PmPeriodExecutionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildFlatWhere(query: QueryPmPeriodExecutionDto): Prisma.PmPeriodExecutionWhereInput {
    // pmProgramWhere & pmPeriodWhere dibangun penuh sebagai variabel bertipe EKSPLISIT
    // dulu, baru di-assign SEKALI ke where.pmPeriod di bawah — bukan mereassign
    // where.pmPeriod berkali-kali dengan literal berbeda-beda seperti sebelumnya.
    // Root cause build gagal di Railway: where.pmPeriod punya tipe union Prisma
    // (Prisma.PmPeriodRelationFilter | Prisma.PmPeriodWhereInput | undefined), dan
    // reassignment bertahap ke field union itu bikin TypeScript strict (tsc asli,
    // beda dari ts-jest transpile-only yang dipakai Jest) menolak shape literalnya.
    const pmProgramWhere: Prisma.PmProgramWhereInput = { deletedAt: null };
    if (query.pmProgramId) {
      pmProgramWhere.id = query.pmProgramId;
    }
    if (query.vendorId) {
      pmProgramWhere.vendorId = query.vendorId;
    }

    const pmPeriodWhere: Prisma.PmPeriodWhereInput = { deletedAt: null, pmProgram: pmProgramWhere };
    if (query.dateFrom || query.dateTo) {
      if (query.dateField !== 'executionDate') {
        pmPeriodWhere.plannedDate = {
          gte: query.dateFrom ? new Date(query.dateFrom) : undefined,
          lte: query.dateTo ? new Date(query.dateTo) : undefined,
        };
      }
    }

    const where: Prisma.PmPeriodExecutionWhereInput = {
      deletedAt: null,
      pmPeriod: pmPeriodWhere,
    };

    if (query.equipmentId) {
      where.equipmentId = query.equipmentId;
    }

    if (query.areaId) {
      where.equipment = { areaId: query.areaId };
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.dateField === 'executionDate' && (query.dateFrom || query.dateTo)) {
      where.executionDate = {
        gte: query.dateFrom ? new Date(query.dateFrom) : undefined,
        lte: query.dateTo ? new Date(query.dateTo) : undefined,
      };
    }

    if (query.search) {
      where.OR = [
        { equipment: { tagNumber: { contains: query.search, mode: 'insensitive' } } },
        { equipment: { service: { contains: query.search, mode: 'insensitive' } } },
        { pmPeriod: { pmProgram: { name: { contains: query.search, mode: 'insensitive' } } } },
        { pmPeriod: { pmProgram: { vendor: { name: { contains: query.search, mode: 'insensitive' } } } } },
      ];
    }

    return where;
  }

  /** List flat "Aktivitas PM" lintas program/vendor/periode — lihat QueryPmPeriodExecutionDto. */
  async findMany(query: QueryPmPeriodExecutionDto) {
    const where = this.buildFlatWhere(query);

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.pmPeriodExecution.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: buildFlatOrderBy(query.sortBy, query.sortOrder),
        include: FLAT_LIST_INCLUDE,
      }),
      this.prisma.pmPeriodExecution.count({ where }),
    ]);

    return { rows, total };
  }

  findById(id: string) {
    return this.prisma.pmPeriodExecution.findFirst({
      where: { id, deletedAt: null },
      include: {
        equipment: { select: { id: true, tagNumber: true, service: true } },
        pmPeriod: { select: { id: true, periodNumber: true, pmProgramId: true } },
        checklistResults: { orderBy: { sortOrder: 'asc' } },
      },
    });
  }

  async update(id: string, dto: UpdatePmPeriodExecutionDto) {
    const { checklistResults, executionDate, workOrderDate, ...rest } = dto;

    // Fitur Highlight Pekerjaan: begitu status BERUBAH jadi Completed ATAU Cancelled,
    // batalkan highlight otomatis (bukan issue aktif lagi) — lihat juga catatan di
    // schema.prisma PmPeriodExecution.isHighlighted. dto.status di sini sudah hasil
    // resolusi PmPeriodExecutionsService.update() (termasuk auto-complete saat
    // executionDate+result diisi).
    const willBeDone = dto.status === 'COMPLETED' || dto.status === 'CANCELLED';

    return this.prisma.$transaction(async (tx: any) => {
      await tx.pmPeriodExecution.update({
        where: { id },
        data: {
          ...rest,
          ...(willBeDone ? { isHighlighted: false } : {}),
          executionDate: executionDate ? new Date(executionDate) : undefined,
          workOrderDate: workOrderDate ? new Date(workOrderDate) : undefined,
        },
      });

      if (checklistResults?.length) {
        for (const item of checklistResults) {
          await tx.pmExecutionChecklistResult.updateMany({
            where: { id: item.id, pmPeriodExecutionId: id },
            data: { result: item.result, notes: item.notes },
          });
        }
      }

      return tx.pmPeriodExecution.findFirst({
        where: { id },
        include: {
          equipment: { select: { id: true, tagNumber: true, service: true } },
          checklistResults: { orderBy: { sortOrder: 'asc' } },
        },
      });
    }, UPDATE_EXECUTION_TX_OPTIONS);
  }

  /** Toggle fitur Highlight Pekerjaan — lihat PmPeriodExecutionsService.setHighlighted() untuk guard-nya. */
  async setHighlighted(id: string, isHighlighted: boolean) {
    await this.prisma.pmPeriodExecution.update({ where: { id }, data: { isHighlighted } });
    return this.findById(id);
  }
}

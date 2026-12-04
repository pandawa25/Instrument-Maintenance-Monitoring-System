import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildSafeOrderBy } from '../../common/utils/safe-order-by.util';

const SORTABLE_FIELDS = ['name', 'startDate', 'status', 'createdAt', 'updatedAt'] as const;
import { QueryPmProgramDto } from './dto/query-pm-program.dto';
import { CreatePmProgramDto } from './dto/create-pm-program.dto';
import { UpdatePmProgramDto } from './dto/update-pm-program.dto';

// Count relasi periods hanya periode AKTIF — tanpa filter ini Prisma ikut menghitung periode
// yang sudah di-soft-delete, sehingga "Total Periode" lebih besar dari daftar yang tampil.
const ACTIVE_PERIODS = { where: { deletedAt: null } } as const;

// Batas baris per createMany — konsisten dengan pola yang sama di PmPeriodsRepository.
const INSERT_CHUNK_SIZE = 1000;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

const DETAIL_INCLUDE = {
  vendor: { select: { id: true, name: true } },
  equipment: {
    include: {
      equipment: {
        select: {
          id: true,
          tagNumber: true,
          service: true,
          area: { select: { areaCode: true } },
          // Diikutkan supaya "Equipment Tercakup" di halaman detail bisa dikelompokkan
          // per Instrument Type (lihat PmProgramsService.toDetail()).
          instrumentName: { select: { id: true, code: true, name: true } },
        },
      },
    },
  },
  checklistItems: {
    where: { deletedAt: null },
    orderBy: { sortOrder: 'asc' as const },
    include: { activityType: { select: { id: true, code: true, name: true } } },
  },
  _count: { select: { periods: ACTIVE_PERIODS } },
} satisfies Prisma.PmProgramInclude;

/**
 * Satu-satunya tempat yang bicara langsung ke Prisma untuk domain PM Program.
 * create/update menangani nested equipment (join) & checklist item dalam 1 transaction
 * (replace-all pattern — form Program dikirim utuh setiap simpan).
 */
@Injectable()
export class PmProgramsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(query: QueryPmProgramDto): Prisma.PmProgramWhereInput {
    const where: Prisma.PmProgramWhereInput = { deletedAt: null };

    if (query.status) {
      where.status = query.status;
    }
    if (query.vendorId) {
      where.vendorId = query.vendorId;
    }
    if (query.equipmentId) {
      where.equipment = { some: { equipmentId: query.equipmentId } };
    }
    if (query.search) {
      where.name = { contains: query.search, mode: 'insensitive' };
    }

    return where;
  }

  async findMany(query: QueryPmProgramDto) {
    const where = this.buildWhere(query);

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.pmProgram.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: buildSafeOrderBy(query.sortBy, query.sortOrder, SORTABLE_FIELDS, 'createdAt'),
        include: {
          vendor: { select: { id: true, name: true } },
          _count: { select: { equipment: true, periods: ACTIVE_PERIODS } },
        },
      }),
      this.prisma.pmProgram.count({ where }),
    ]);

    return { rows, total };
  }

  findById(id: string) {
    return this.prisma.pmProgram.findFirst({ where: { id, deletedAt: null }, include: DETAIL_INCLUDE });
  }

  create(dto: CreatePmProgramDto) {
    const { equipmentIds, checklistItems, startDate, ...rest } = dto;

    return this.prisma.pmProgram.create({
      data: {
        ...rest,
        startDate: new Date(startDate),
        equipment: { createMany: { data: equipmentIds.map((equipmentId) => ({ equipmentId })) } },
        checklistItems: checklistItems?.length
          ? {
              createMany: {
                data: checklistItems.map((item, index) => ({
                  activityTypeId: item.activityTypeId,
                  description: item.description,
                  sortOrder: item.sortOrder ?? index,
                })),
              },
            }
          : undefined,
      },
      include: DETAIL_INCLUDE,
    });
  }

  async update(id: string, dto: UpdatePmProgramDto) {
    const { equipmentIds, checklistItems, startDate, ...rest } = dto;

    return this.prisma.$transaction(async (tx: any) => {
      await tx.pmProgram.update({
        where: { id },
        data: { ...rest, startDate: startDate ? new Date(startDate) : undefined },
      });

      if (equipmentIds) {
        await tx.pmProgramEquipment.deleteMany({ where: { pmProgramId: id } });
        await tx.pmProgramEquipment.createMany({
          data: equipmentIds.map((equipmentId) => ({ pmProgramId: id, equipmentId })),
        });
      }

      if (checklistItems) {
        await tx.pmChecklistItem.deleteMany({ where: { pmProgramId: id } });
        if (checklistItems.length) {
          await tx.pmChecklistItem.createMany({
            data: checklistItems.map((item, index) => ({
              pmProgramId: id,
              activityTypeId: item.activityTypeId,
              description: item.description,
              sortOrder: item.sortOrder ?? index,
            })),
          });
        }
      }

      // Equipment program berubah -> Periode yang BELUM selesai (lihat syncPeriodEquipment)
      // ikut disesuaikan supaya "Total Equipment" per Periode tidak basi/ketinggalan.
      // Checklist template untuk execution BARU dibaca dari checklist yang sudah diupdate
      // di atas, sehingga equipment baru ikut dapat checklist terkini program.
      if (equipmentIds) {
        await this.syncPeriodEquipment(tx, id, equipmentIds);
      }

      return tx.pmProgram.findFirst({ where: { id }, include: DETAIL_INCLUDE });
    }, { timeout: 30_000, maxWait: 10_000 });
  }

  /**
   * Sinkronkan ulang equipment Periode secara manual — dipakai tombol "Sinkronkan Equipment"
   * di halaman detail Program. Berguna untuk:
   * (a) backfill Periode yang equipment Program-nya berubah SEBELUM fitur auto-sync ini ada,
   * (b) alat verifikasi kalau ada laporan "tidak sync" — hasil panggilan ini independen dari
   *     cache frontend, jadi langsung menunjukkan apakah datanya memang belum sinkron di DB.
   * Equipment program diambil ulang dari tabel pm_program_equipment TERKINI (bukan dari input
   * user), supaya hasilnya selalu konsisten dengan apa yang tersimpan saat ini.
   */
  async resyncPeriodEquipment(pmProgramId: string) {
    return this.prisma.$transaction(async (tx: any) => {
      const programEquipment = await tx.pmProgramEquipment.findMany({
        where: { pmProgramId },
        select: { equipmentId: true },
      });
      const equipmentIds = programEquipment.map((pe: any) => pe.equipmentId);
      return this.syncPeriodEquipment(tx, pmProgramId, equipmentIds);
    }, { timeout: 30_000, maxWait: 10_000 });
  }

  /**
   * Opsi A (disetujui): samakan baris PmPeriodExecution tiap Periode yang BELUM selesai
   * dengan daftar equipment program yang terkini.
   *
   * "Belum selesai" = ada minimal 1 execution aktif yang statusnya bukan COMPLETED/CANCELLED,
   * ATAU periode itu belum punya execution sama sekali. Periode yang SEMUA execution-nya
   * sudah resolved (Completed/Cancelled) dianggap histori tertutup — TIDAK disentuh sama
   * sekali, konsisten dengan aturan "periode dengan completed execution tidak bisa dihapus".
   *
   * - Equipment baru di program -> dibuatkan execution PENDING + checklist (snapshot dari
   *   checklist program TERKINI), di tiap periode yang belum selesai.
   * - Equipment yang dikeluarkan dari program -> execution-nya di periode yang belum selesai:
   *     - kalau masih benar-benar kosong (status PENDING, belum ada tanggal/hasil/catatan sama
   *       sekali) -> dihapus permanen (tidak ada histori yang hilang).
   *     - kalau sudah ada data (apa pun statusnya, kecuali sudah Completed) -> ditandai
   *       CANCELLED (bukan dihapus) supaya catatan yang sudah terisi tidak hilang.
   *     - kalau sudah Completed -> dibiarkan apa adanya (pekerjaan itu sudah benar-benar
   *       selesai dikerjakan, tidak dibatalkan retroaktif hanya karena equipment keluar dari
   *       cakupan program ke depannya).
   */
  private async syncPeriodEquipment(tx: any, pmProgramId: string, currentEquipmentIds: string[]) {
    const currentSet = new Set(currentEquipmentIds);
    const summary = { periodsChecked: 0, periodsSkippedClosed: 0, added: 0, hardDeleted: 0, cancelled: 0 };

    const checklistTemplate = await tx.pmChecklistItem.findMany({
      where: { pmProgramId, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      include: { activityType: { select: { name: true } } },
    });

    const periods = await tx.pmPeriod.findMany({
      where: { pmProgramId, deletedAt: null },
      select: {
        id: true,
        executions: {
          where: { deletedAt: null },
          select: {
            id: true,
            equipmentId: true,
            status: true,
            executionDate: true,
            result: true,
            findings: true,
            actionTaken: true,
          },
        },
      },
    });

    for (const period of periods) {
      summary.periodsChecked += 1;
      const resolvedCount = period.executions.filter(
        (e: any) => e.status === 'COMPLETED' || e.status === 'CANCELLED',
      ).length;
      const isClosed = period.executions.length > 0 && resolvedCount === period.executions.length;
      if (isClosed) {
        summary.periodsSkippedClosed += 1;
        continue; // histori tertutup, jangan disentuh
      }

      const existingEquipmentIds = new Set(period.executions.map((e: any) => e.equipmentId));

      // --- Equipment baru -> tambah execution PENDING ---
      const toAdd = currentEquipmentIds.filter((eqId) => !existingEquipmentIds.has(eqId));
      if (toAdd.length) {
        summary.added += toAdd.length;
        const newExecutions = toAdd.map((equipmentId) => ({ id: randomUUID(), pmPeriodId: period.id, equipmentId }));
        for (const rows of chunk(newExecutions, INSERT_CHUNK_SIZE)) {
          await tx.pmPeriodExecution.createMany({ data: rows });
        }
        if (checklistTemplate.length) {
          const checklistRows = newExecutions.flatMap((execution: any) =>
            checklistTemplate.map((item: any) => ({
              pmPeriodExecutionId: execution.id,
              activityTypeName: item.activityType.name,
              description: item.description,
              sortOrder: item.sortOrder,
            })),
          );
          for (const rows of chunk(checklistRows, INSERT_CHUNK_SIZE)) {
            await tx.pmExecutionChecklistResult.createMany({ data: rows });
          }
        }
      }

      // --- Equipment dikeluarkan dari program -> hapus (kalau kosong) atau cancel ---
      const toRemove = period.executions.filter((e: any) => !currentSet.has(e.equipmentId));
      const toHardDeleteIds: string[] = [];
      const toCancelIds: string[] = [];
      for (const execution of toRemove) {
        if (execution.status === 'COMPLETED') continue; // pekerjaan selesai, jangan diotak-atik
        const isUntouched =
          execution.status === 'PENDING' &&
          !execution.executionDate &&
          !execution.result &&
          !execution.findings &&
          !execution.actionTaken;
        if (isUntouched) {
          toHardDeleteIds.push(execution.id);
        } else if (execution.status !== 'CANCELLED') {
          toCancelIds.push(execution.id);
        }
      }
      if (toHardDeleteIds.length) {
        summary.hardDeleted += toHardDeleteIds.length;
        await tx.pmPeriodExecution.deleteMany({ where: { id: { in: toHardDeleteIds } } });
      }
      if (toCancelIds.length) {
        summary.cancelled += toCancelIds.length;
        await tx.pmPeriodExecution.updateMany({
          where: { id: { in: toCancelIds } },
          data: { status: 'CANCELLED', isHighlighted: false },
        });
      }
    }

    return summary;
  }

  softDelete(id: string) {
    return this.prisma.pmProgram.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  countPeriods(id: string) {
    return this.prisma.pmPeriod.count({ where: { pmProgramId: id, deletedAt: null } });
  }
}

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildSafeOrderBy } from '../../common/utils/safe-order-by.util';
import { QueryNotificationDto } from './dto/query-notification.dto';

const SORTABLE_FIELDS = ['notificationNo', 'notifDate', 'lifecycleStage', 'createdAt'] as const;

// Select ringkas untuk list — field kaya yang baru ditambahkan (description/status/dst)
// ditampilkan apa adanya, sama pola dgn WorkOrdersRepository.LIST_SELECT.
const LIST_SELECT = {
  id: true,
  notificationNo: true,
  notifType: true,
  notifDate: true,
  description: true,
  userStatus: true,
  systemStatus: true,
  lifecycleStage: true,
  reportedBy: true,
  priority: true,
  functionalLocation: true,
  equipmentId: true,
  equipmentTagRaw: true,
  equipment: {
    select: { id: true, tagNumber: true, service: true, area: { select: { id: true, areaCode: true, areaName: true } } },
  },
  // Dipakai turunkan "Sudah ada WO" / "Belum ada WO" di UI tanpa query count terpisah —
  // lihat catatan di schema.prisma Notification.lifecycleStage soal flag ORAS.
  workOrders: {
    select: { id: true, orderNo: true, lifecycleStage: true, userStatus: true, systemStatus: true },
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.NotificationSelect;

/** Satu-satunya tempat yang bicara langsung ke Prisma untuk domain Notification. */
@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(query: QueryNotificationDto): Prisma.NotificationWhereInput {
    const where: Prisma.NotificationWhereInput = { deletedAt: null };

    if (query.equipmentId) {
      where.equipmentId = query.equipmentId;
    }

    if (query.areaId) {
      where.equipment = { areaId: query.areaId };
    }

    if (query.lifecycleStage) {
      where.lifecycleStage = query.lifecycleStage;
    }

    if (query.notifType) {
      where.notifType = query.notifType;
    }

    if (query.unmatchedOnly) {
      where.equipmentId = null;
    }

    if (query.withoutWorkOrderOnly) {
      where.workOrders = { none: { deletedAt: null } };
    }

    if (query.dateFrom || query.dateTo) {
      where.notifDate = {
        ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
        ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
      };
    }

    if (query.search) {
      where.OR = [
        { notificationNo: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
        { workOrders: { some: { orderNo: { contains: query.search, mode: 'insensitive' } } } },
      ];
    }

    return where;
  }

  async findMany(query: QueryNotificationDto) {
    const where = this.buildWhere(query);

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        // notifDate NULLS LAST — lihat catatan di buildSafeOrderBy soal baris stub (belum
        // pernah di-import dari file Notification sendiri) yang numpuk di atas kalau tidak.
        orderBy: buildSafeOrderBy(query.sortBy, query.sortOrder, SORTABLE_FIELDS, 'notifDate', ['notifDate']),
        select: LIST_SELECT,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return { rows, total };
  }

  findById(id: string) {
    return this.prisma.notification.findFirst({
      where: { id, deletedAt: null },
      select: LIST_SELECT,
    });
  }

  /**
   * Jumlah per tahap siklus (IN_PROCESS/COMPLETED) — dasar ringkasan stepper di atas list.
   * Menghormati filter lain yang sedang aktif (TAPI bukan filter lifecycleStage itu sendiri),
   * pola sama WorkOrdersRepository.getStageCounts().
   */
  async getStageCounts(query: QueryNotificationDto) {
    const where = this.buildWhere({ ...query, lifecycleStage: undefined, skip: query.skip });
    const grouped = await this.prisma.notification.groupBy({
      by: ['lifecycleStage'],
      where,
      _count: { _all: true },
    });

    const counts: Record<string, number> = { IN_PROCESS: 0, COMPLETED: 0 };
    for (const g of grouped as { lifecycleStage: string; _count: { _all: number } }[]) {
      counts[g.lifecycleStage] = g._count._all;
    }
    return counts;
  }

  /**
   * Daftar nilai distinct `notifType` (non-null) untuk dropdown filter — diurutkan A-Z.
   * Pola sama dengan WorkOrdersRepository.getDistinctOrderTypes(): notifType adalah kode
   * mentah dari SAP (mis. M1/M2/M3), bukan master data tersendiri, jadi diambil langsung
   * dari data yang sudah ter-import.
   */
  async getDistinctNotifTypes(): Promise<string[]> {
    const rows = await this.prisma.notification.findMany({
      where: { deletedAt: null, notifType: { not: null } },
      distinct: ['notifType'],
      select: { notifType: true },
      orderBy: { notifType: 'asc' },
    });
    return rows.map((r: { notifType: string | null }) => r.notifType as string);
  }
}

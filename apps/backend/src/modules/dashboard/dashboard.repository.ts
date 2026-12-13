import { Injectable } from '@nestjs/common';
import { EquipmentStatus, MaintenanceStatus, PmExecutionStatus, WorkOrderLifecycleStage } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Satu-satunya tempat yang bicara langsung ke Prisma untuk agregat Dashboard.
 * Read-only murni — tidak ada mutasi di sini. Query dibuat lintas modul
 * (Area, Equipment, Corrective Maintenance, PM, Spare Part) langsung lewat
 * PrismaService supaya Dashboard tidak perlu import banyak module lain
 * hanya untuk baca data ringkas.
 */
@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getSummaryCounts() {
    const [totalArea, totalEquipment, openMaintenance, completedMaintenance, pmExecutionPending, sparePartLowStockRows] =
      await Promise.all([
        this.prisma.area.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
        this.prisma.equipment.count({ where: { deletedAt: null } }),
        this.prisma.correctiveMaintenance.count({
          where: { deletedAt: null, status: { in: ['OPEN', 'IN_PROGRESS'] } },
        }),
        this.prisma.correctiveMaintenance.count({ where: { deletedAt: null, status: 'COMPLETED' } }),
        // Konsisten dengan openMaintenance di atas (OPEN+IN_PROGRESS = "masih perlu
        // dikerjakan") — PENDING+IN_PROGRESS, bukan PENDING saja (sejak IN_PROGRESS
        // ditambahkan ke PmExecutionStatus 29 Nov 2026).
        this.prisma.pmPeriodExecution.count({ where: { deletedAt: null, status: { in: ['PENDING', 'IN_PROGRESS'] } } }),
        // Ambang low-stock sekarang per item (SparePart.minStock, lihat revisi Spare Part
        // Stock In/Out/Inventory Dashboard) — bukan lagi angka tetap 5 untuk semua part.
        // Angka ini sama persis dengan yang dipakai Inventory Dashboard spare part.
        this.prisma.$queryRaw<{ count: bigint }[]>`
          SELECT COUNT(*)::bigint AS count FROM "spare_parts"
          WHERE "deleted_at" IS NULL AND "status" = 'ACTIVE' AND "stock" <= "min_stock"
        `,
      ]);

    return {
      totalArea,
      totalEquipment,
      openMaintenance,
      completedMaintenance,
      pmExecutionPending,
      sparePartLowStock: Number(sparePartLowStockRows[0]?.count ?? 0),
    };
  }

  // Tren 12 bulan terakhir — di-zero-fill di service supaya bulan tanpa data tetap muncul di chart.
  async getMaintenanceDatesLastMonths(since: Date) {
    return this.prisma.correctiveMaintenance.findMany({
      where: { deletedAt: null, maintenanceDate: { gte: since } },
      select: { maintenanceDate: true },
    });
  }

  // Tren PM 12 bulan terakhir — PASANGAN getMaintenanceDatesLastMonths di atas, tapi pakai
  // executionDate (tanggal AKTUAL equipment itu dikerjakan), BUKAN pmPeriod.plannedDate
  // (tanggal rencana yang sama untuk SEMUA equipment dalam 1 periode). Kalau pakai
  // plannedDate, 1 periode dengan 50 equipment akan muncul sebagai "50 kejadian di tanggal
  // yang sama" meski pengerjaannya nyatanya menyebar beberapa hari — menyesatkan untuk
  // tren bulanan yang tujuannya melihat aktivitas PM riil per equipment, bulan ke bulan.
  // Konsekuensi: eksekusi yang masih PENDING (executionDate null) otomatis tidak ikut
  // dihitung di bulan manapun sampai benar-benar dikerjakan — ini memang perilaku yang
  // diinginkan, bukan bug (PENDING belum punya "kapan terjadi").
  async getPmExecutionDatesLastMonths(since: Date) {
    return this.prisma.pmPeriodExecution.findMany({
      where: { deletedAt: null, executionDate: { gte: since } },
      select: { executionDate: true },
    });
  }

  // `from`/`to` opsional (dari DateRangePicker di Dashboard) — filter berdasarkan
  // maintenanceDate, konsisten dengan field yang dipakai chart tren bulanan.
  async getMaintenanceCountByArea(from?: Date, to?: Date) {
    const grouped = await this.prisma.correctiveMaintenance.groupBy({
      by: ['areaId'],
      // areaId nullable sejak fitur "Perlu Review" (baris hasil Import ESPK yang equipment-nya
      // belum dihubungkan, lihat CorrectiveMaintenance.needsReview) — dikecualikan di sini,
      // sama seperti getFailuresInPeriod(): tidak bisa diatribusikan ke area manapun sampai
      // dilengkapi lewat edit biasa.
      where: {
        deletedAt: null,
        areaId: { not: null },
        ...(from && to ? { maintenanceDate: { gte: from, lte: to } } : {}),
      },
      _count: { _all: true },
    });
    const groupedWithArea = grouped as (typeof grouped[number] & { areaId: string })[];

    const areas = await this.prisma.area.findMany({
      where: { id: { in: groupedWithArea.map((g) => g.areaId) } },
      select: { id: true, areaCode: true, areaName: true },
    });
    const areaMap = new Map(areas.map((a) => [a.id, a]));

    return groupedWithArea.map((g) => ({
      areaCode: areaMap.get(g.areaId)?.areaCode ?? '-',
      areaName: areaMap.get(g.areaId)?.areaName ?? '-',
      count: g._count._all,
    }));
  }

  // PmPeriodExecution tidak punya kolom areaId langsung (area ada di Equipment),
  // jadi tidak bisa pakai groupBy biasa seperti CM di atas — ambil equipment.areaId
  // lalu agregasi di JS. Cukup untuk skala 1 plant/<20 user (lihat catatan serupa
  // di getFailuresInPeriod/getPmExecutionsInPeriod).
  // `from`/`to` filter berdasarkan executionDate (tanggal AKTUAL eksekusi) — PM yang
  // masih PENDING (executionDate null) otomatis tidak ikut terhitung saat filter
  // tanggal aktif, sama seperti pola di getMaintenanceTrend().
  async getPmExecutionCountByArea(from?: Date, to?: Date) {
    const rows = await this.prisma.pmPeriodExecution.findMany({
      where: { deletedAt: null, ...(from && to ? { executionDate: { gte: from, lte: to } } : {}) },
      select: { equipment: { select: { areaId: true } } },
    });

    const counts = new Map<string, number>();
    for (const row of rows) {
      counts.set(row.equipment.areaId, (counts.get(row.equipment.areaId) ?? 0) + 1);
    }

    const areas = await this.prisma.area.findMany({
      where: { id: { in: Array.from(counts.keys()) } },
      select: { id: true, areaCode: true, areaName: true },
    });
    const areaMap = new Map(areas.map((a) => [a.id, a]));

    return Array.from(counts.entries()).map(([areaId, count]) => ({
      areaCode: areaMap.get(areaId)?.areaCode ?? '-',
      areaName: areaMap.get(areaId)?.areaName ?? '-',
      count,
    }));
  }

  // --- Sebaran Equipment (inventory/populasi, bukan kejadian maintenance) ---

  async getEquipmentCountByArea() {
    const grouped = await this.prisma.equipment.groupBy({
      by: ['areaId'],
      where: { deletedAt: null },
      _count: { _all: true },
    });

    const areas = await this.prisma.area.findMany({
      where: { id: { in: grouped.map((g) => g.areaId) } },
      select: { id: true, areaCode: true, areaName: true },
    });
    const areaMap = new Map(areas.map((a) => [a.id, a]));

    return grouped.map((g) => ({
      areaCode: areaMap.get(g.areaId)?.areaCode ?? '-',
      areaName: areaMap.get(g.areaId)?.areaName ?? '-',
      count: g._count._all,
    }));
  }

  async getEquipmentCountByType() {
    const grouped = await this.prisma.equipment.groupBy({
      by: ['instrumentNameId'],
      where: { deletedAt: null },
      _count: { _all: true },
    });

    const instrumentNames = await this.prisma.instrumentName.findMany({
      where: { id: { in: grouped.map((g) => g.instrumentNameId) } },
      select: { id: true, code: true, name: true },
    });
    const nameMap = new Map(instrumentNames.map((i) => [i.id, i]));

    return grouped.map((g) => ({
      code: nameMap.get(g.instrumentNameId)?.code ?? '-',
      name: nameMap.get(g.instrumentNameId)?.name ?? '-',
      count: g._count._all,
    }));
  }

  async getEquipmentCountByStatus() {
    const grouped = await this.prisma.equipment.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: { _all: true },
    });

    return grouped.map((g) => ({ status: g.status, count: g._count._all }));
  }

  async getEquipmentCountByCriticality() {
    const grouped = await this.prisma.equipment.groupBy({
      by: ['criticality'],
      where: { deletedAt: null },
      _count: { _all: true },
    });

    return grouped.map((g) => ({ criticality: g.criticality, count: g._count._all }));
  }

  async getMaintenanceCountByFailureCategory(from?: Date, to?: Date) {
    const grouped = await this.prisma.correctiveMaintenance.groupBy({
      by: ['failureCategory'],
      // failureCategory nullable sejak fitur "Perlu Review" — dikecualikan di sini supaya
      // tidak muncul sebagai kategori "null" yang membingungkan di chart (sama seperti
      // getMaintenanceCountByArea()); baris itu baru ikut dihitung setelah dilengkapi.
      where: {
        deletedAt: null,
        failureCategory: { not: null },
        ...(from && to ? { maintenanceDate: { gte: from, lte: to } } : {}),
      },
      _count: { _all: true },
    });
    const groupedWithCategory = grouped as (typeof grouped[number] & { failureCategory: NonNullable<(typeof grouped)[number]['failureCategory']> })[];

    return groupedWithCategory.map((g) => ({ category: g.failureCategory, count: g._count._all }));
  }

  // CANCELLED sengaja TIDAK dihitung di sini sama sekali (bukan completed, bukan pending,
  // bukan in-progress) — dianggap dibatalkan secara administratif, bukan non-compliance.
  async getPmComplianceCounts() {
    const [completed, inProgress, pendingExecutions] = await Promise.all([
      this.prisma.pmPeriodExecution.count({ where: { deletedAt: null, status: 'COMPLETED' } }),
      this.prisma.pmPeriodExecution.count({ where: { deletedAt: null, status: 'IN_PROGRESS' } }),
      this.prisma.pmPeriodExecution.findMany({
        where: { deletedAt: null, status: 'PENDING' },
        select: { pmPeriod: { select: { plannedDate: true } } },
      }),
    ]);

    return { completed, inProgress, pendingExecutions };
  }

  getLatestMaintenance(take: number) {
    return this.prisma.correctiveMaintenance.findMany({
      where: { deletedAt: null },
      orderBy: { maintenanceDate: 'desc' },
      take,
      select: {
        id: true,
        maintenanceDate: true,
        failureCategory: true,
        status: true,
        equipment: { select: { tagNumber: true, service: true } },
        area: { select: { areaCode: true } },
        // Fallback tampilan "Tag Number" di widget "Latest Maintenance" selama baris ini
        // belum dihubungkan ke equipment (needsReview) — lihat catatan di schema.prisma.
        importedTagNumberRaw: true,
      },
    });
  }

  // --- KPI Dashboard (MTTR, MTBF, PM Compliance Rate) ---
  // Dihitung on-the-fly dari data existing (bukan tabel agregat) — cukup untuk skala 1 plant/<20 user.

  async getFailuresInPeriod(since: Date) {
    return this.prisma.correctiveMaintenance.findMany({
      // equipmentId: { not: null } — kecualikan baris "Perlu Review" (hasil Import ESPK yang
      // equipment-nya belum dihubungkan, lihat CorrectiveMaintenance.needsReview) dari
      // perhitungan KPI per-equipment/per-area: tidak bisa diatribusikan ke equipment manapun
      // sampai dilengkapi lewat edit biasa.
      where: { deletedAt: null, maintenanceDate: { gte: since }, status: 'COMPLETED', equipmentId: { not: null } },
      select: {
        maintenanceDate: true,
        downtimeHours: true,
        equipmentId: true,
        equipment: { select: { tagNumber: true, service: true, areaId: true } },
      },
      orderBy: { maintenanceDate: 'asc' },
    });
  }

  // CANCELLED dikecualikan dari perhitungan PM Compliance Rate (KPI) — dianggap
  // dibatalkan administratif, bukan kegagalan jadwal (lihat getPmComplianceCounts()).
  async getPmExecutionsInPeriod(since: Date) {
    return this.prisma.pmPeriodExecution.findMany({
      where: { deletedAt: null, status: { not: 'CANCELLED' }, pmPeriod: { plannedDate: { gte: since } } },
      select: {
        status: true,
        equipmentId: true,
        equipment: { select: { tagNumber: true, service: true, areaId: true } },
      },
    });
  }

  async getActiveEquipmentForHealthIndex() {
    return this.prisma.equipment.findMany({
      where: { deletedAt: null },
      select: { id: true, tagNumber: true, service: true, areaId: true, criticality: true },
    });
  }

  async getAreaLookup() {
    const areas = await this.prisma.area.findMany({ where: { deletedAt: null }, select: { id: true, areaCode: true, areaName: true } });
    return new Map(areas.map((a) => [a.id, a]));
  }

  // --- Instrument Readiness Dashboard (GET /dashboard/readiness) ---
  // Snapshot KONDISI SAAT INI per equipment (bukan agregat historis seperti Health
  // Index) — lihat deriveReadinessCategory() di DashboardService untuk logika kategorinya.

  async getEquipmentForReadiness() {
    return this.prisma.equipment.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        tagNumber: true,
        service: true,
        areaId: true,
        instrumentNameId: true,
        criticality: true,
        status: true,
        conditionStatus: true,
        conditionNote: true,
      },
    });
  }

  /** Dipakai readiness by instrument type (Flow Transmitter, Level Transmitter, dst) — mirror getAreaLookup(). */
  async getInstrumentNameLookup() {
    const rows = await this.prisma.instrumentName.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true },
    });
    return new Map(rows.map((r) => [r.id, r]));
  }

  /** ID equipment yang punya Corrective Maintenance masih terbuka (belum Completed/Cancelled). */
  async getEquipmentIdsWithOpenMaintenance(): Promise<Set<string>> {
    const rows = await this.prisma.correctiveMaintenance.findMany({
      where: { deletedAt: null, status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_MATERIAL'] }, equipmentId: { not: null } },
      select: { equipmentId: true },
      distinct: ['equipmentId'],
    });
    return new Set(rows.map((r) => r.equipmentId as string));
  }

  /**
   * ID equipment yang punya PM Period Execution overdue — status belum selesai
   * (PENDING/IN_PROGRESS) DAN plannedDate periode-nya sudah lewat hari ini.
   * Konsisten dengan derivePeriodStatus() (dashboard.service.ts) yang mendefinisikan
   * OVERDUE sebagai plannedDate < awal hari ini.
   */
  async getEquipmentIdsWithOverduePm(): Promise<Set<string>> {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const rows = await this.prisma.pmPeriodExecution.findMany({
      where: {
        deletedAt: null,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
        pmPeriod: { plannedDate: { lt: startOfToday } },
      },
      select: { equipmentId: true },
      distinct: ['equipmentId'],
    });
    return new Set(rows.map((r) => r.equipmentId));
  }

  // --- Dashboard Trend (GET /dashboard/trend) ---
  // Dipakai saat 1 kotak summary di tab Dashboard diklik — masing-masing cuma ambil kolom
  // tanggal (+downtimeHours khusus kpi_downtime_hours) dalam rentang [from, to), lalu
  // di-bucket per hari di service (bukan di sini) — pola yang sama dengan
  // getMaintenanceDatesLastMonths di atas, cuma granularitasnya harian & rentangnya custom.

  async getMaintenanceDatesInRange(from: Date, to: Date, status?: MaintenanceStatus) {
    return this.prisma.correctiveMaintenance.findMany({
      where: { deletedAt: null, maintenanceDate: { gte: from, lt: to }, ...(status ? { status } : {}) },
      select: { maintenanceDate: true },
    });
  }

  async getCompletedMaintenanceDatesInRange(from: Date, to: Date) {
    return this.prisma.correctiveMaintenance.findMany({
      where: { deletedAt: null, status: 'COMPLETED', maintenanceDate: { gte: from, lt: to } },
      select: { maintenanceDate: true, downtimeHours: true },
    });
  }

  async getEquipmentCreatedDatesInRange(from: Date, to: Date, status?: EquipmentStatus) {
    return this.prisma.equipment.findMany({
      where: { deletedAt: null, createdAt: { gte: from, lt: to }, ...(status ? { status } : {}) },
      select: { createdAt: true },
    });
  }

  // Dipakai getTrend() (chart "Grafik Performa Maintenance" + kotak summary clickable).
  // FIX: sebelumnya filter & bucket SELALU pakai pmPeriod.plannedDate — PM yang sudah
  // COMPLETED dengan executionDate (tanggal AKTUAL dikerjakan) di dalam rentang [from, to)
  // tapi plannedDate periode-nya di LUAR rentang itu jadi tidak ikut terhitung sama sekali
  // (ter-filter habis di WHERE), sehingga tren Preventive bisa tampil flat 0 padahal datanya
  // ada. Sekarang konsisten dengan getPmExecutionDatesLastMonths/getPmExecutionCountByArea:
  // executionDate dipakai kalau sudah ada (PM sudah dikerjakan), plannedDate cuma fallback
  // untuk eksekusi yang belum dikerjakan (PENDING/IN_PROGRESS, executionDate masih null).
  async getPmExecutionDatesInRange(from: Date, to: Date, status?: PmExecutionStatus) {
    return this.prisma.pmPeriodExecution.findMany({
      where: {
        deletedAt: null,
        ...(status ? { status } : {}),
        OR: [
          { executionDate: { gte: from, lt: to } },
          { executionDate: null, pmPeriod: { plannedDate: { gte: from, lt: to } } },
        ],
      },
      select: { executionDate: true, pmPeriod: { select: { plannedDate: true } } },
    });
  }

  async getWorkOrderDatesInRange(from: Date, to: Date, opts: { stage?: WorkOrderLifecycleStage; unmatchedOnly?: boolean } = {}) {
    return this.prisma.workOrder.findMany({
      where: {
        deletedAt: null,
        basicStartDate: { gte: from, lt: to },
        ...(opts.stage ? { lifecycleStage: opts.stage } : {}),
        ...(opts.unmatchedOnly ? { equipmentId: null } : {}),
      },
      select: { basicStartDate: true },
    });
  }

  // Periode PM yang masih punya eksekusi PENDING atau IN_PROGRESS (masih ada pekerjaan
  // tersisa) — urut yang paling mendesak (plannedDate terdekat) dulu. CANCELLED/COMPLETED
  // tidak dihitung "masih ada pekerjaan".
  getUpcomingPmPeriods(take: number) {
    return this.prisma.pmPeriod.findMany({
      where: { deletedAt: null, executions: { some: { status: { in: ['PENDING', 'IN_PROGRESS'] } } } },
      orderBy: { plannedDate: 'asc' },
      take,
      include: {
        pmProgram: { select: { id: true, name: true, vendor: { select: { name: true } } } },
        executions: { select: { status: true } },
      },
    });
  }
}

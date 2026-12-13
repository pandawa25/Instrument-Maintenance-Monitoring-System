import { DashboardRepository } from './dashboard.repository';

// CANCELLED (ditambahkan 29 Nov 2026 ke PmExecutionStatus) sengaja dikecualikan dari
// perhitungan PM Compliance — baik di chart "PM Compliance" (getPmComplianceCounts)
// maupun di KPI PM Compliance Rate (getPmExecutionsInPeriod). Lihat catatan di
// dashboard.repository.ts untuk alasannya (dibatalkan administratif, bukan non-compliance).
function buildRepository() {
  const prisma = {
    pmPeriodExecution: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    correctiveMaintenance: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    area: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    equipment: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    instrumentName: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const repository = new DashboardRepository(prisma as any);
  return { repository, prisma };
}

describe('DashboardRepository.getInstrumentNameLookup', () => {
  it('mengembalikan Map dari id -> {id, code, name}, hanya yang belum deleted', async () => {
    const { repository, prisma } = buildRepository();
    (prisma.instrumentName.findMany as jest.Mock).mockResolvedValue([
      { id: 'itype-flow', code: 'FT', name: 'Flow Transmitter' },
    ]);

    const lookup = await repository.getInstrumentNameLookup();

    expect(prisma.instrumentName.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } }),
    );
    expect(lookup.get('itype-flow')).toEqual({ id: 'itype-flow', code: 'FT', name: 'Flow Transmitter' });
  });
});

describe('DashboardRepository.getPmComplianceCounts', () => {
  it('menghitung completed & inProgress terpisah, CANCELLED tidak masuk query manapun', async () => {
    const { repository, prisma } = buildRepository();
    (prisma.pmPeriodExecution.count as jest.Mock).mockResolvedValueOnce(5).mockResolvedValueOnce(2);

    const result = await repository.getPmComplianceCounts();

    expect(prisma.pmPeriodExecution.count).toHaveBeenNthCalledWith(1, {
      where: { deletedAt: null, status: 'COMPLETED' },
    });
    expect(prisma.pmPeriodExecution.count).toHaveBeenNthCalledWith(2, {
      where: { deletedAt: null, status: 'IN_PROGRESS' },
    });
    expect(prisma.pmPeriodExecution.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, status: 'PENDING' },
      select: { pmPeriod: { select: { plannedDate: true } } },
    });
    expect(result).toEqual({ completed: 5, inProgress: 2, pendingExecutions: [] });
  });
});

describe('DashboardRepository.getPmExecutionDatesLastMonths', () => {
  it('filter pakai executionDate (bukan pmPeriod.plannedDate) — Fase 4, 30 Nov 2026', async () => {
    const { repository, prisma } = buildRepository();
    const since = new Date('2026-01-01');

    await repository.getPmExecutionDatesLastMonths(since);

    expect(prisma.pmPeriodExecution.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, executionDate: { gte: since } },
      select: { executionDate: true },
    });
  });
});

describe('DashboardRepository.getMaintenanceCountByArea — filter tanggal (DateRangePicker)', () => {
  it('tanpa from/to -> where cuma deletedAt (perilaku lama)', async () => {
    const { repository, prisma } = buildRepository();

    await repository.getMaintenanceCountByArea();

    expect(prisma.correctiveMaintenance.groupBy).toHaveBeenCalledWith({
      by: ['areaId'],
      where: { deletedAt: null, areaId: { not: null } },
      _count: { _all: true },
    });
  });

  it('dengan from/to -> filter maintenanceDate gte/lte ikut masuk where', async () => {
    const { repository, prisma } = buildRepository();
    const from = new Date('2026-10-01');
    const to = new Date('2026-10-31T23:59:59.999');

    await repository.getMaintenanceCountByArea(from, to);

    expect(prisma.correctiveMaintenance.groupBy).toHaveBeenCalledWith({
      by: ['areaId'],
      where: { deletedAt: null, areaId: { not: null }, maintenanceDate: { gte: from, lte: to } },
      _count: { _all: true },
    });
  });

  it('baris "Perlu Review" (areaId null) dikecualikan dari hasil', async () => {
    const { repository, prisma } = buildRepository();
    (prisma.correctiveMaintenance.groupBy as jest.Mock).mockResolvedValueOnce([
      { areaId: 'area-1', _count: { _all: 3 } },
    ]);
    (prisma.area.findMany as jest.Mock).mockResolvedValueOnce([
      { id: 'area-1', areaCode: 'A1', areaName: 'Area 1' },
    ]);

    const result = await repository.getMaintenanceCountByArea();

    expect(result).toEqual([{ areaCode: 'A1', areaName: 'Area 1', count: 3 }]);
  });
});

describe('DashboardRepository.getPmExecutionCountByArea — filter tanggal (DateRangePicker)', () => {
  it('dengan from/to -> filter executionDate (bukan plannedDate) gte/lte ikut masuk where', async () => {
    const { repository, prisma } = buildRepository();
    const from = new Date('2026-10-01');
    const to = new Date('2026-10-31T23:59:59.999');

    await repository.getPmExecutionCountByArea(from, to);

    expect(prisma.pmPeriodExecution.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, executionDate: { gte: from, lte: to } },
      select: { equipment: { select: { areaId: true } } },
    });
  });
});

// Regresi bug "tren Preventive flat 0 padahal datanya ada" — lihat catatan di
// DashboardRepository.getPmExecutionDatesInRange.
describe('DashboardRepository.getPmExecutionDatesInRange', () => {
  it('filter OR: executionDate dalam rentang, ATAU (executionDate null + plannedDate periode dalam rentang)', async () => {
    const { repository, prisma } = buildRepository();
    const from = new Date('2026-11-01');
    const to = new Date('2026-11-30');

    await repository.getPmExecutionDatesInRange(from, to, 'COMPLETED');

    expect(prisma.pmPeriodExecution.findMany).toHaveBeenCalledWith({
      where: {
        deletedAt: null,
        status: 'COMPLETED',
        OR: [
          { executionDate: { gte: from, lt: to } },
          { executionDate: null, pmPeriod: { plannedDate: { gte: from, lt: to } } },
        ],
      },
      select: { executionDate: true, pmPeriod: { select: { plannedDate: true } } },
    });
  });
});

describe('DashboardRepository.getPmExecutionsInPeriod', () => {
  it('query mengecualikan status CANCELLED (status: { not: "CANCELLED" })', async () => {
    const { repository, prisma } = buildRepository();
    const since = new Date('2026-01-01');

    await repository.getPmExecutionsInPeriod(since);

    expect(prisma.pmPeriodExecution.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deletedAt: null, status: { not: 'CANCELLED' }, pmPeriod: { plannedDate: { gte: since } } },
      }),
    );
  });
});

describe('DashboardRepository.getEquipmentIdsWithOpenMaintenance', () => {
  it('filter status OPEN/IN_PROGRESS/WAITING_MATERIAL, kecualikan baris needsReview (equipmentId null)', async () => {
    const { repository, prisma } = buildRepository();
    (prisma.correctiveMaintenance.findMany as jest.Mock).mockResolvedValue([
      { equipmentId: 'eq-1' },
      { equipmentId: 'eq-2' },
    ]);

    const result = await repository.getEquipmentIdsWithOpenMaintenance();

    expect(prisma.correctiveMaintenance.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_MATERIAL'] }, equipmentId: { not: null } },
      select: { equipmentId: true },
      distinct: ['equipmentId'],
    });
    expect(result).toEqual(new Set(['eq-1', 'eq-2']));
  });
});

describe('DashboardRepository.getEquipmentIdsWithOverduePm', () => {
  it('filter status belum selesai (PENDING/IN_PROGRESS) DAN plannedDate periode sudah lewat', async () => {
    const { repository, prisma } = buildRepository();
    (prisma.pmPeriodExecution.findMany as jest.Mock).mockResolvedValue([{ equipmentId: 'eq-3' }]);

    const result = await repository.getEquipmentIdsWithOverduePm();

    expect(prisma.pmPeriodExecution.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          status: { in: ['PENDING', 'IN_PROGRESS'] },
          pmPeriod: { plannedDate: { lt: expect.any(Date) } },
        }),
      }),
    );
    expect(result).toEqual(new Set(['eq-3']));
  });
});

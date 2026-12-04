import { PmProgramsRepository } from './pm-programs.repository';

function build() {
  const prisma = {
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    pmProgram: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
    },
    pmProgramEquipment: {
      count: jest.fn().mockResolvedValue(0),
    },
    pmPeriodExecution: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  return { repository: new PmProgramsRepository(prisma as any), prisma };
}

describe('PmProgramsRepository — total periode hanya periode aktif', () => {
  it('list: _count.periods difilter deletedAt null (periode soft-deleted tidak ikut dihitung)', async () => {
    const { repository, prisma } = build();

    await repository.findMany({ skip: 0, limit: 10 } as any);

    const include = prisma.pmProgram.findMany.mock.calls[0][0].include;
    expect(include._count.select.periods).toEqual({ where: { deletedAt: null } });
  });

  it('detail: _count.periods difilter deletedAt null', async () => {
    const { repository, prisma } = build();

    await repository.findById('program-1');

    const include = prisma.pmProgram.findFirst.mock.calls[0][0].include;
    expect(include._count.select.periods).toEqual({ where: { deletedAt: null } });
  });
});

// getCoverage ditambahkan 4 Des 2026 untuk dashboard cakupan tahunan Program PER_PERIOD —
// lihat PmProgramsService.getCoverage() & migration 20261204100000_pm_program_equipment_scope_mode.
describe('PmProgramsRepository.getCoverage', () => {
  it('menghitung persentase dari completed (distinct equipment) / totalPool', async () => {
    const { repository, prisma } = build();
    prisma.pmProgramEquipment.count.mockResolvedValue(10);
    prisma.pmPeriodExecution.findMany.mockResolvedValue([
      { equipmentId: 'eq-1' },
      { equipmentId: 'eq-2' },
      { equipmentId: 'eq-3' },
    ]);

    const result = await repository.getCoverage('program-1', 2026);

    expect(result).toEqual({ year: 2026, totalPool: 10, completed: 3, percentage: 30 });
  });

  it('memfilter execution hanya status COMPLETED & plannedDate di tahun yang diminta', async () => {
    const { repository, prisma } = build();

    await repository.getCoverage('program-1', 2026);

    const where = prisma.pmPeriodExecution.findMany.mock.calls[0][0].where;
    expect(where.status).toBe('COMPLETED');
    expect(where.pmPeriod.pmProgramId).toBe('program-1');
    expect(where.pmPeriod.plannedDate.gte.getUTCFullYear()).toBe(2026);
    expect(where.pmPeriod.plannedDate.lt.getUTCFullYear()).toBe(2027);
  });

  it('totalPool 0 -> percentage 0 (tidak divide-by-zero)', async () => {
    const { repository, prisma } = build();
    prisma.pmProgramEquipment.count.mockResolvedValue(0);

    const result = await repository.getCoverage('program-1', 2026);

    expect(result.percentage).toBe(0);
  });
});

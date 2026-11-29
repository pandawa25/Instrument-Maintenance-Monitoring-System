import { PmPeriodExecutionsRepository } from './pm-period-executions.repository';

const EXEC_ID = 'exec-1';

function build() {
  const tx = {
    pmPeriodExecution: {
      update: jest.fn().mockResolvedValue(undefined),
      findFirst: jest.fn().mockResolvedValue({ id: EXEC_ID }),
    },
    pmExecutionChecklistResult: { updateMany: jest.fn().mockResolvedValue(undefined) },
  };
  const prisma = {
    // Dukung 2 bentuk $transaction Prisma: callback (dipakai update()) dan array
    // (dipakai findMany() — lihat describe('findMany') di bawah).
    $transaction: jest.fn((arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (t: typeof tx) => unknown)(tx),
    ),
    pmPeriodExecution: {
      update: jest.fn().mockResolvedValue(undefined),
      findFirst: jest.fn().mockResolvedValue({ id: EXEC_ID }),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn().mockResolvedValue([]),
    },
  };
  const repository = new PmPeriodExecutionsRepository(prisma as any);
  return { repository, tx, prisma };
}

function baseQuery(overrides: Record<string, unknown> = {}) {
  return { page: 1, limit: 20, sortBy: 'plannedDate', sortOrder: 'desc', skip: 0, ...overrides } as any;
}

describe('PmPeriodExecutionsRepository.update — auto-clear Highlight Pekerjaan', () => {
  it('status berubah ke COMPLETED: isHighlighted ikut di-set false', async () => {
    const { repository, tx } = build();

    await repository.update(EXEC_ID, { status: 'COMPLETED' } as any);

    expect(tx.pmPeriodExecution.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ isHighlighted: false }) }),
    );
  });

  it('auto-complete (executionDate+result tanpa status eksplisit, resolusi di service): isHighlighted ikut false', async () => {
    const { repository, tx } = build();

    // Service yang me-resolve status jadi COMPLETED sebelum memanggil repository — di sini
    // langsung kirim payload yang sudah di-resolve, sesuai kontrak repository.update().
    await repository.update(EXEC_ID, { executionDate: '2026-11-01', result: 'OK', status: 'COMPLETED' } as any);

    expect(tx.pmPeriodExecution.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ isHighlighted: false }) }),
    );
  });

  it('update TANPA status (masih PENDING): isHighlighted TIDAK disentuh', async () => {
    const { repository, tx } = build();

    await repository.update(EXEC_ID, { findings: 'catatan' } as any);

    const callData = tx.pmPeriodExecution.update.mock.calls[0][0].data;
    expect(callData).not.toHaveProperty('isHighlighted');
  });

  it('status berubah ke CANCELLED: isHighlighted ikut di-set false (ditambahkan 29 Nov 2026)', async () => {
    const { repository, tx } = build();

    await repository.update(EXEC_ID, { status: 'CANCELLED' } as any);

    expect(tx.pmPeriodExecution.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ isHighlighted: false }) }),
    );
  });

  it('status berubah ke IN_PROGRESS: isHighlighted TIDAK disentuh (masih issue aktif)', async () => {
    const { repository, tx } = build();

    await repository.update(EXEC_ID, { status: 'IN_PROGRESS' } as any);

    const callData = tx.pmPeriodExecution.update.mock.calls[0][0].data;
    expect(callData).not.toHaveProperty('isHighlighted');
  });
});

// List flat "Aktivitas PM" (fase 2) — lihat QueryPmPeriodExecutionDto.
describe('PmPeriodExecutionsRepository.findMany — list flat Aktivitas PM', () => {
  it('where dasar: hanya baris aktif (deletedAt null) milik periode & program yang juga aktif', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery());

    const where = (prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where).toEqual({
      deletedAt: null,
      pmPeriod: { deletedAt: null, pmProgram: { deletedAt: null } },
    });
  });

  it('filter areaId -> where.equipment.areaId', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery({ areaId: 'area-1' }));

    const where = (prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.equipment).toEqual({ areaId: 'area-1' });
  });

  it('filter vendorId & pmProgramId digabung di where.pmPeriod.pmProgram', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery({ vendorId: 'vendor-1', pmProgramId: 'program-1' }));

    const where = (prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].where;
    // deletedAt: null tetap ikut terbawa dari seed where dasar (soft-delete filter tidak hilang).
    expect(where.pmPeriod.pmProgram).toEqual({ deletedAt: null, id: 'program-1', vendorId: 'vendor-1' });
  });

  it('dateField=plannedDate (default): filter di where.pmPeriod.plannedDate', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery({ dateFrom: '2026-11-01', dateTo: '2026-11-30' }));

    const where = (prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.pmPeriod.plannedDate).toEqual({ gte: new Date('2026-11-01'), lte: new Date('2026-11-30') });
    expect(where.executionDate).toBeUndefined();
  });

  it('dateField=executionDate: filter langsung di where.executionDate (bukan di pmPeriod)', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery({ dateFrom: '2026-11-01', dateTo: '2026-11-30', dateField: 'executionDate' }));

    const where = (prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.executionDate).toEqual({ gte: new Date('2026-11-01'), lte: new Date('2026-11-30') });
    expect(where.pmPeriod.plannedDate).toBeUndefined();
  });

  it('search: OR ke tagNumber/service equipment & nama program/vendor', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery({ search: 'PT-001' }));

    const where = (prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.OR).toEqual([
      { equipment: { tagNumber: { contains: 'PT-001', mode: 'insensitive' } } },
      { equipment: { service: { contains: 'PT-001', mode: 'insensitive' } } },
      { pmPeriod: { pmProgram: { name: { contains: 'PT-001', mode: 'insensitive' } } } },
      { pmPeriod: { pmProgram: { vendor: { name: { contains: 'PT-001', mode: 'insensitive' } } } } },
    ]);
  });

  it('sortBy plannedDate (default) -> orderBy nested pmPeriod.plannedDate', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery());

    expect((prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].orderBy).toEqual({
      pmPeriod: { plannedDate: 'desc' },
    });
  });

  it('sortBy executionDate -> orderBy flat executionDate', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery({ sortBy: 'executionDate', sortOrder: 'asc' }));

    expect((prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].orderBy).toEqual({
      executionDate: 'asc',
    });
  });

  it('sortBy tidak dikenal -> fallback diam-diam ke plannedDate (tidak throw)', async () => {
    const { repository, prisma } = build();

    await repository.findMany(baseQuery({ sortBy: 'DROP TABLE users;' }));

    expect((prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0].orderBy).toEqual({
      pmPeriod: { plannedDate: 'desc' },
    });
  });

  it('pagination: skip/take dari query, total dari count terpisah', async () => {
    const { repository, prisma } = build();
    (prisma.pmPeriodExecution.findMany as jest.Mock).mockResolvedValue([{ id: 'a' }]);
    (prisma.pmPeriodExecution.count as jest.Mock).mockResolvedValue(42);

    const result = await repository.findMany(baseQuery({ page: 3, limit: 10, skip: 20 }));

    expect((prisma.pmPeriodExecution.findMany as jest.Mock).mock.calls[0][0]).toEqual(
      expect.objectContaining({ skip: 20, take: 10 }),
    );
    expect(result).toEqual({ rows: [{ id: 'a' }], total: 42 });
  });
});

describe('PmPeriodExecutionsRepository.getStatusCounts', () => {
  it('menghitung total & per status, filter status dari query dibuang dari where', async () => {
    const { repository, prisma } = build();
    (prisma.pmPeriodExecution.count as jest.Mock).mockResolvedValue(7);
    (prisma.pmPeriodExecution.groupBy as jest.Mock).mockResolvedValue([
      { status: 'PENDING', _count: { _all: 3 } },
      { status: 'COMPLETED', _count: { _all: 4 } },
    ]);

    // status: 'PENDING' di query TIDAK boleh ikut membatasi count (lihat komentar di
    // repository) — count & groupBy harus tetap dipanggil dengan where TANPA status.
    const result = await repository.getStatusCounts(baseQuery({ status: 'PENDING' }));

    const countWhere = (prisma.pmPeriodExecution.count as jest.Mock).mock.calls[0][0].where;
    const groupByWhere = (prisma.pmPeriodExecution.groupBy as jest.Mock).mock.calls[0][0].where;
    expect(countWhere.status).toBeUndefined();
    expect(groupByWhere.status).toBeUndefined();

    expect(result).toEqual({ ALL: 7, PENDING: 3, IN_PROGRESS: 0, COMPLETED: 4, CANCELLED: 0 });
  });
});

describe('PmPeriodExecutionsRepository.setHighlighted', () => {
  it('meng-update is_highlighted lalu mengembalikan baris lengkap', async () => {
    const { repository, prisma } = build();
    (prisma.pmPeriodExecution.findFirst as jest.Mock).mockResolvedValue({ id: EXEC_ID, isHighlighted: true });

    const result = await repository.setHighlighted(EXEC_ID, true);

    expect(prisma.pmPeriodExecution.update).toHaveBeenCalledWith({
      where: { id: EXEC_ID },
      data: { isHighlighted: true },
    });
    expect(result).toEqual({ id: EXEC_ID, isHighlighted: true });
  });
});

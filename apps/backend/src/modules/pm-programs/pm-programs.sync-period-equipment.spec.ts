import { PmProgramsRepository } from './pm-programs.repository';

/**
 * Keputusan user (2026-12-04): PmProgramsRepository.update() mensinkronkan PmPeriodExecution
 * di SEMUA Periode — termasuk yang sudah Completed — begitu equipmentIds program diganti.
 * Lihat komentar syncPeriodEquipment() di pm-programs.repository.ts untuk aturan lengkapnya.
 */
function buildRepository(periods: any[], checklistTemplate: any[] = []) {
  const tx = {
    pmProgram: {
      // equipmentScopeMode 'FULL' (default) -> syncPeriodEquipment tetap jalan seperti biasa
      // untuk semua test existing di file ini (lihat juga spec khusus mode PER_PERIOD di bawah).
      findUnique: jest.fn().mockResolvedValue({ equipmentScopeMode: 'FULL' }),
      update: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn().mockResolvedValue({ id: 'program-1' }),
    },
    pmProgramEquipment: { deleteMany: jest.fn(), createMany: jest.fn() },
    pmChecklistItem: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue(checklistTemplate),
    },
    pmPeriod: { findMany: jest.fn().mockResolvedValue(periods) },
    pmPeriodExecution: {
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
    },
    pmExecutionChecklistResult: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
  };
  const prisma = { $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) };
  return { repository: new PmProgramsRepository(prisma as any), tx };
}

describe('PmProgramsRepository.update — sync equipment Periode (Opsi A)', () => {
  it('periode yang SEMUA execution-nya sudah Completed tetap ikut disinkronkan (histori dibuka kembali)', async () => {
    const periods = [
      {
        id: 'period-closed',
        executions: [
          { id: 'ex-1', equipmentId: 'eq-old', status: 'COMPLETED', executionDate: '2026-01-01', result: 'OK', findings: null, actionTaken: null },
        ],
      },
    ];
    const { repository, tx } = buildRepository(periods);

    await repository.update('program-1', { equipmentIds: ['eq-old', 'eq-new'] } as any);

    // eq-old sudah Completed -> dibiarkan (tidak ikut deleteMany/updateMany).
    expect(tx.pmPeriodExecution.deleteMany).not.toHaveBeenCalled();
    expect(tx.pmPeriodExecution.updateMany).not.toHaveBeenCalled();
    // eq-new baru -> tetap dapat execution PENDING walau periode-nya sudah 100% Completed.
    expect(tx.pmPeriodExecution.createMany).toHaveBeenCalledTimes(1);
    expect(tx.pmPeriodExecution.createMany.mock.calls[0][0].data).toHaveLength(1);
    expect(tx.pmPeriodExecution.createMany.mock.calls[0][0].data[0].equipmentId).toBe('eq-new');
  });

  it('equipment baru di program -> dibuatkan execution PENDING + checklist di periode yang belum selesai', async () => {
    const periods = [{ id: 'period-open', executions: [] }];
    const template = [{ sortOrder: 0, description: 'Cek visual', activityType: { name: 'Kalibrasi' } }];
    const { repository, tx } = buildRepository(periods, template);

    await repository.update('program-1', { equipmentIds: ['eq-a', 'eq-b'] } as any);

    expect(tx.pmPeriodExecution.createMany).toHaveBeenCalledTimes(1);
    const createdRows = tx.pmPeriodExecution.createMany.mock.calls[0][0].data;
    expect(createdRows).toHaveLength(2);
    expect(createdRows.map((r: any) => r.equipmentId).sort()).toEqual(['eq-a', 'eq-b']);
    expect(tx.pmExecutionChecklistResult.createMany).toHaveBeenCalledTimes(1);
    expect(tx.pmExecutionChecklistResult.createMany.mock.calls[0][0].data).toHaveLength(2); // 2 equipment x 1 item
  });

  it('equipment dikeluarkan dari program & execution-nya masih kosong -> dihapus permanen', async () => {
    const periods = [
      {
        id: 'period-open',
        executions: [
          { id: 'ex-empty', equipmentId: 'eq-removed', status: 'PENDING', executionDate: null, result: null, findings: null, actionTaken: null },
        ],
      },
    ];
    const { repository, tx } = buildRepository(periods);

    await repository.update('program-1', { equipmentIds: [] } as any);

    expect(tx.pmPeriodExecution.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['ex-empty'] } } });
    expect(tx.pmPeriodExecution.updateMany).not.toHaveBeenCalled();
  });

  it('equipment dikeluarkan dari program tapi execution-nya sudah ada data -> ditandai CANCELLED, bukan dihapus', async () => {
    const periods = [
      {
        id: 'period-open',
        executions: [
          { id: 'ex-filled', equipmentId: 'eq-removed', status: 'IN_PROGRESS', executionDate: '2026-02-01', result: null, findings: 'ada temuan', actionTaken: null },
        ],
      },
    ];
    const { repository, tx } = buildRepository(periods);

    await repository.update('program-1', { equipmentIds: [] } as any);

    expect(tx.pmPeriodExecution.deleteMany).not.toHaveBeenCalled();
    expect(tx.pmPeriodExecution.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['ex-filled'] } },
      data: { status: 'CANCELLED', isHighlighted: false },
    });
  });

  it('equipment dikeluarkan dari program tapi execution-nya sudah COMPLETED -> dibiarkan apa adanya', async () => {
    const periods = [
      {
        id: 'period-open',
        executions: [
          { id: 'ex-done', equipmentId: 'eq-removed', status: 'COMPLETED', executionDate: '2026-01-01', result: 'OK', findings: null, actionTaken: null },
          { id: 'ex-pending', equipmentId: 'eq-kept', status: 'PENDING', executionDate: null, result: null, findings: null, actionTaken: null },
        ],
      },
    ];
    const { repository, tx } = buildRepository(periods);

    await repository.update('program-1', { equipmentIds: ['eq-kept'] } as any);

    expect(tx.pmPeriodExecution.deleteMany).not.toHaveBeenCalled();
    expect(tx.pmPeriodExecution.updateMany).not.toHaveBeenCalled();
    expect(tx.pmPeriodExecution.createMany).not.toHaveBeenCalled();
  });

  it('tidak melakukan sync sama sekali kalau update() tidak mengirim equipmentIds', async () => {
    const { repository, tx } = buildRepository([]);

    await repository.update('program-1', { name: 'Ganti nama saja' } as any);

    expect(tx.pmPeriod.findMany).not.toHaveBeenCalled();
  });

  // equipmentScopeMode=PER_PERIOD ditambahkan 4 Des 2026 — equipment Program jadi pool
  // master untuk mode ini, jadi auto-sync HARUS tetap mati meski equipmentIds dikirim.
  it('mode PER_PERIOD: auto-sync TIDAK dijalankan meski equipmentIds dikirim', async () => {
    const { repository, tx } = buildRepository([{ id: 'period-1', executions: [] }]);
    tx.pmProgram.findUnique.mockResolvedValue({ equipmentScopeMode: 'PER_PERIOD' });

    await repository.update('program-1', { equipmentIds: ['eq-1', 'eq-2'] } as any);

    expect(tx.pmProgramEquipment.deleteMany).toHaveBeenCalled(); // pool master tetap diganti
    expect(tx.pmProgramEquipment.createMany).toHaveBeenCalled();
    expect(tx.pmPeriod.findMany).not.toHaveBeenCalled(); // tapi Periode TIDAK ikut disentuh
  });

  it('equipmentScopeMode dikirim eksplisit di dto (bukan dari current) dipakai untuk keputusan sync', async () => {
    const { repository, tx } = buildRepository([{ id: 'period-1', executions: [] }]);
    // current di DB masih FULL, tapi dto ini SEDANG mengubah ke PER_PERIOD -> sync harus ikut dimatikan.
    tx.pmProgram.findUnique.mockResolvedValue({ equipmentScopeMode: 'FULL' });

    await repository.update('program-1', { equipmentScopeMode: 'PER_PERIOD', equipmentIds: ['eq-1'] } as any);

    expect(tx.pmPeriod.findMany).not.toHaveBeenCalled();
  });
});

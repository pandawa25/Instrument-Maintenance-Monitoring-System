import { ConflictException } from '@nestjs/common';
import { PmPeriodsService } from './pm-periods.service';

const PROGRAM_ID = 'program-1';

function period(overrides: Record<string, unknown> = {}) {
  return {
    id: 'period-1',
    pmProgramId: PROGRAM_ID,
    periodNumber: 2,
    plannedDate: new Date('2026-10-01'),
    remarks: null,
    createdAt: new Date(),
    executions: [],
    ...overrides,
  };
}

function build() {
  const repository = {
    getNextPeriodNumber: jest.fn().mockResolvedValue(5),
    findByNumber: jest.fn().mockResolvedValue(null),
    findById: jest.fn().mockResolvedValue(period()),
    findManyByProgram: jest.fn().mockResolvedValue([]),
    createWithExecutions: jest.fn().mockResolvedValue({ id: 'period-new' }),
    update: jest.fn().mockResolvedValue(undefined),
    countCompletedExecutions: jest.fn().mockResolvedValue(0),
    softDelete: jest.fn().mockResolvedValue(undefined),
  };
  const programsService = {
    findOne: jest.fn().mockResolvedValue({ checklistItems: [], equipment: [{ id: 'eq-1' }] }),
  };
  const service = new PmPeriodsService(repository as any, programsService as any);
  return { service, repository, programsService };
}

describe('PmPeriodsService.createPeriod', () => {
  it('tanpa periodNumber: otomatis memakai nomor berikutnya', async () => {
    const { service, repository } = build();

    await service.createPeriod(PROGRAM_ID, { plannedDate: '2026-11-01' });

    expect(repository.createWithExecutions.mock.calls[0][1]).toBe(5);
    expect(repository.findByNumber).not.toHaveBeenCalled();
  });

  it('dengan periodNumber manual: memakai nomor itu setelah dicek tidak bentrok', async () => {
    const { service, repository } = build();

    await service.createPeriod(PROGRAM_ID, { periodNumber: 12, plannedDate: '2026-11-01' });

    expect(repository.findByNumber).toHaveBeenCalledWith(PROGRAM_ID, 12);
    expect(repository.getNextPeriodNumber).not.toHaveBeenCalled();
    expect(repository.createWithExecutions.mock.calls[0][1]).toBe(12);
  });

  it('menolak nomor yang sudah dipakai periode aktif (409)', async () => {
    const { service, repository } = build();
    repository.findByNumber.mockResolvedValue({ id: 'other' });

    await expect(service.createPeriod(PROGRAM_ID, { periodNumber: 3, plannedDate: '2026-11-01' })).rejects.toThrow(
      /sudah dipakai periode lain/,
    );
    expect(repository.createWithExecutions).not.toHaveBeenCalled();
  });
});

// equipmentScopeMode=PER_PERIOD ditambahkan 4 Des 2026 — lihat migration
// 20261204100000_pm_program_equipment_scope_mode & catatan desain di pm-periods.service.ts.
describe('PmPeriodsService.createPeriod — equipmentScopeMode PER_PERIOD', () => {
  it('FULL (default): equipmentIds dto diabaikan, selalu pakai equipment Program', async () => {
    const { service, repository, programsService } = build();
    programsService.findOne.mockResolvedValue({
      equipmentScopeMode: 'FULL',
      checklistItems: [],
      equipment: [{ id: 'eq-1' }, { id: 'eq-2' }],
    });

    await service.createPeriod(PROGRAM_ID, { plannedDate: '2026-11-01', equipmentIds: ['eq-99'] });

    expect(repository.createWithExecutions.mock.calls[0][4]).toEqual(['eq-1', 'eq-2']);
  });

  it('PER_PERIOD: equipmentIds dto dipakai kalau valid (subset pool)', async () => {
    const { service, repository, programsService } = build();
    programsService.findOne.mockResolvedValue({
      equipmentScopeMode: 'PER_PERIOD',
      checklistItems: [],
      equipment: [{ id: 'eq-1' }, { id: 'eq-2' }, { id: 'eq-3' }],
    });

    await service.createPeriod(PROGRAM_ID, { plannedDate: '2026-11-01', equipmentIds: ['eq-1', 'eq-3'] });

    expect(repository.createWithExecutions.mock.calls[0][4]).toEqual(['eq-1', 'eq-3']);
  });

  it('PER_PERIOD: equipmentIds kosong/tidak dikirim -> 400', async () => {
    const { service, programsService } = build();
    programsService.findOne.mockResolvedValue({
      equipmentScopeMode: 'PER_PERIOD',
      checklistItems: [],
      equipment: [{ id: 'eq-1' }],
    });

    await expect(service.createPeriod(PROGRAM_ID, { plannedDate: '2026-11-01' })).rejects.toThrow(
      /equipmentIds wajib diisi/,
    );
  });

  it('PER_PERIOD: equipmentIds di luar pool Program -> 400', async () => {
    const { service, programsService } = build();
    programsService.findOne.mockResolvedValue({
      equipmentScopeMode: 'PER_PERIOD',
      checklistItems: [],
      equipment: [{ id: 'eq-1' }],
    });

    await expect(
      service.createPeriod(PROGRAM_ID, { plannedDate: '2026-11-01', equipmentIds: ['eq-1', 'eq-OUTSIDE'] }),
    ).rejects.toThrow(/bukan bagian dari pool/);
  });
});

describe('PmPeriodsService.update', () => {
  it('mengubah nomor periode ke nomor yang bebas', async () => {
    const { service, repository } = build();

    await service.update('period-1', { periodNumber: 9 });

    expect(repository.findByNumber).toHaveBeenCalledWith(PROGRAM_ID, 9);
    expect(repository.update).toHaveBeenCalledWith('period-1', { periodNumber: 9 });
  });

  it('menolak nomor yang sudah dipakai periode lain (tidak ada swap diam-diam)', async () => {
    const { service, repository } = build();
    repository.findByNumber.mockResolvedValue({ id: 'other' });

    await expect(service.update('period-1', { periodNumber: 3 })).rejects.toBeInstanceOf(ConflictException);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('PATCH yang mengirim nomor lama (tidak berubah) tidak dicek bentrok', async () => {
    const { service, repository } = build();

    await service.update('period-1', { periodNumber: 2, remarks: 'revisi' });

    expect(repository.findByNumber).not.toHaveBeenCalled();
    expect(repository.update).toHaveBeenCalled();
  });

  it('mengubah tanggal/remarks saja tidak menyentuh pengecekan nomor', async () => {
    const { service, repository } = build();

    await service.update('period-1', { plannedDate: '2026-12-01' });

    expect(repository.findByNumber).not.toHaveBeenCalled();
  });
});

describe('PmPeriodsService.getNextPeriodNumber', () => {
  it('mengembalikan nomor otomatis berikutnya', async () => {
    const { service } = build();

    expect(await service.getNextPeriodNumber(PROGRAM_ID)).toEqual({ nextPeriodNumber: 5 });
  });
});

// CANCELLED ditambahkan 29 Nov 2026 — status periode harus menganggap CANCELLED
// sebagai "tidak ada lagi pekerjaan tersisa" (resolved), tapi completedEquipment
// TETAP cuma menghitung yang benar-benar COMPLETED (lihat catatan di pm-periods.service.ts).
describe('PmPeriodsService — status periode dengan eksekusi CANCELLED', () => {
  it('findOne: semua eksekusi COMPLETED+CANCELLED -> status COMPLETED, completedEquipment tidak menghitung yang cancelled', async () => {
    const { service, repository } = build();
    repository.findById.mockResolvedValue(
      period({
        executions: [
          { status: 'COMPLETED', equipment: {}, checklistResults: [] },
          { status: 'COMPLETED', equipment: {}, checklistResults: [] },
          { status: 'CANCELLED', equipment: {}, checklistResults: [] },
        ],
      }),
    );

    const result = await service.findOne('period-1');

    expect(result.status).toBe('COMPLETED');
    expect(result.totalEquipment).toBe(3);
    expect(result.completedEquipment).toBe(2);
    expect(result.cancelledEquipment).toBe(1);
  });

  it('findAllForProgram: campuran PENDING+CANCELLED -> status IN_PROGRESS (bukan SCHEDULED)', async () => {
    const { service, repository } = build();
    repository.findManyByProgram.mockResolvedValue([
      period({
        plannedDate: new Date('2099-01-01'), // jauh di masa depan — pastikan bukan cabang OVERDUE
        executions: [
          { status: 'PENDING' },
          { status: 'CANCELLED' },
        ],
      }),
    ]);

    const [result] = await service.findAllForProgram(PROGRAM_ID);

    expect(result.status).toBe('IN_PROGRESS');
    expect(result.completedEquipment).toBe(0);
    expect(result.cancelledEquipment).toBe(1);
  });

  it('findAllForProgram: semua PENDING (belum ada yang cancelled/completed) -> tetap SCHEDULED', async () => {
    const { service, repository } = build();
    repository.findManyByProgram.mockResolvedValue([
      period({
        plannedDate: new Date('2099-01-01'), // jauh di masa depan — pastikan bukan cabang OVERDUE
        executions: [{ status: 'PENDING' }, { status: 'PENDING' }],
      }),
    ]);

    const [result] = await service.findAllForProgram(PROGRAM_ID);

    expect(result.status).toBe('SCHEDULED');
  });
});

describe('PmPeriodsService.remove', () => {
  it('eksekusi CANCELLED tidak menghalangi hapus periode (hanya COMPLETED yang menghalangi)', async () => {
    const { service, repository } = build();
    repository.countCompletedExecutions.mockResolvedValue(0);

    await service.remove('period-1');

    expect(repository.softDelete).toHaveBeenCalledWith('period-1');
  });

  it('menolak hapus kalau masih ada eksekusi COMPLETED', async () => {
    const { service, repository } = build();
    repository.countCompletedExecutions.mockResolvedValue(2);

    await expect(service.remove('period-1')).rejects.toThrow(/eksekusi selesai/);
    expect(repository.softDelete).not.toHaveBeenCalled();
  });
});

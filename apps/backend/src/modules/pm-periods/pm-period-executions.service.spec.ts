import { BadRequestException } from '@nestjs/common';
import { PmPeriodExecutionsService } from './pm-period-executions.service';

const EXEC_ID = 'exec-1';

function build(currentStatus: string) {
  const repository = {
    findById: jest.fn().mockResolvedValue({ id: EXEC_ID, status: currentStatus, checklistResults: [] }),
    setHighlighted: jest.fn().mockResolvedValue({ id: EXEC_ID, status: currentStatus, checklistResults: [] }),
    findMany: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
  };
  const service = new PmPeriodExecutionsService(repository as any);
  return { service, repository };
}

function executionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'exec-1',
    equipment: { id: 'eq-1', tagNumber: 'PT-001', service: 'Pressure', area: { id: 'area-1', areaCode: 'AR-01', areaName: 'Area 1' } },
    pmPeriod: {
      id: 'period-1',
      periodNumber: 3,
      plannedDate: new Date('2026-12-01'),
      pmProgram: { id: 'program-1', name: 'PM FGDS', vendor: { id: 'vendor-1', name: 'PT Vendor' } },
    },
    executionDate: null,
    result: null,
    vendorPersonnel: null,
    status: 'PENDING',
    isHighlighted: false,
    ...overrides,
  };
}

describe('PmPeriodExecutionsService.setHighlighted — fitur Highlight Pekerjaan', () => {
  it('menandai (true) eksekusi berstatus PENDING: diizinkan', async () => {
    const { service, repository } = build('PENDING');

    await service.setHighlighted(EXEC_ID, true);

    expect(repository.setHighlighted).toHaveBeenCalledWith(EXEC_ID, true);
  });

  it('menandai (true) eksekusi berstatus COMPLETED: ditolak', async () => {
    const { service, repository } = build('COMPLETED');

    await expect(service.setHighlighted(EXEC_ID, true)).rejects.toThrow(BadRequestException);
    expect(repository.setHighlighted).not.toHaveBeenCalled();
  });

  it('membatalkan tanda (false) pada eksekusi Completed: tetap diizinkan', async () => {
    const { service, repository } = build('COMPLETED');

    await service.setHighlighted(EXEC_ID, false);

    expect(repository.setHighlighted).toHaveBeenCalledWith(EXEC_ID, false);
  });

  it('menandai (true) eksekusi berstatus CANCELLED: ditolak (ditambahkan 29 Nov 2026)', async () => {
    const { service, repository } = build('CANCELLED');

    await expect(service.setHighlighted(EXEC_ID, true)).rejects.toThrow(BadRequestException);
    expect(repository.setHighlighted).not.toHaveBeenCalled();
  });

  it('menandai (true) eksekusi berstatus IN_PROGRESS: diizinkan (masih issue aktif)', async () => {
    const { service, repository } = build('IN_PROGRESS');

    await service.setHighlighted(EXEC_ID, true);

    expect(repository.setHighlighted).toHaveBeenCalledWith(EXEC_ID, true);
  });
});

describe('PmPeriodExecutionsService.findAll — list flat Aktivitas PM', () => {
  it('memetakan row repository ke bentuk list item (equipment+area, pmPeriod, pmProgram, vendor)', async () => {
    const { service, repository } = build('PENDING');
    repository.findMany.mockResolvedValue({ rows: [executionRow()], total: 1 });

    const result = await service.findAll({ page: 1, limit: 20 } as any);

    expect(result.data).toEqual([
      {
        id: 'exec-1',
        equipment: { id: 'eq-1', tagNumber: 'PT-001', service: 'Pressure', area: { id: 'area-1', areaCode: 'AR-01', areaName: 'Area 1' } },
        pmPeriod: { id: 'period-1', periodNumber: 3, plannedDate: new Date('2026-12-01') },
        pmProgram: { id: 'program-1', name: 'PM FGDS' },
        vendor: { id: 'vendor-1', name: 'PT Vendor' },
        executionDate: null,
        result: null,
        vendorPersonnel: null,
        status: 'PENDING',
        isHighlighted: false,
      },
    ]);
    expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
  });

  it('meneruskan query apa adanya ke repository.findMany', async () => {
    const { service, repository } = build('PENDING');
    const query = { page: 2, limit: 10, areaId: 'area-1', status: 'IN_PROGRESS' } as any;

    await service.findAll(query);

    expect(repository.findMany).toHaveBeenCalledWith(query);
  });
});

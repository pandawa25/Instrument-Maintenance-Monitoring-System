import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { MaintenanceImportService } from './maintenance-import.service';
import * as parser from './maintenance-espk-import.util';

jest.mock('./maintenance-espk-import.util', () => ({
  ...jest.requireActual('./maintenance-espk-import.util'),
  parseEspkWorkbookAsync: jest.fn(),
}));

const parseEspkWorkbookAsyncMock = parser.parseEspkWorkbookAsync as jest.Mock;

function baseParsedRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    sourceRowNumber: 3,
    subIndex: 1,
    subTotal: 1,
    spkNumberRaw: 'SPK-001',
    spkNumber: 'SPK-001',
    area: 'Area A',
    unit: 'Unit 1',
    tagNumberRaw: '100-PT-201',
    priorityEspk: 'High',
    priority: 'HIGH',
    statusEspk: 'NEW',
    status: 'OPEN',
    problemDescription: 'Transmitter error',
    actionTaken: undefined,
    issuedAt: new Date('2026-11-01T08:00:00Z'),
    finishedAt: undefined,
    closedAt: undefined,
    reportedBy: 'budi',
    sikaNumber: undefined,
    ...overrides,
  };
}

function build() {
  const importBatchRepository = {
    createBatchWithRows: jest.fn(),
    countActionsForCommittableRows: jest.fn().mockResolvedValue({ createRows: 0, updateRows: 0, noChangeRows: 0 }),
    findBatchById: jest.fn(),
    findRows: jest.fn(),
    findRow: jest.fn(),
    updateRowAndRecount: jest.fn(),
    findCommittableRows: jest.fn(),
    updateStatus: jest.fn(),
    findLatestCommitted: jest.fn(),
  };
  const maintenanceRepository = {
    findExistingSpkNumbers: jest.fn().mockResolvedValue(new Set()),
    createManyFromImport: jest.fn(),
    getImportedDateRange: jest.fn(),
  };
  const equipmentService = {
    findAllActiveEquipmentByTagUpper: jest.fn().mockResolvedValue(new Map()),
    findOne: jest.fn(),
  };
  const usersService = {
    findOne: jest.fn(),
  };
  const prisma = {
    equipment: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (fn: any) => fn({ correctiveMaintenance: { createMany: jest.fn() }, importBatch: { update: jest.fn() } })),
  };

  const service = new MaintenanceImportService(
    prisma as any,
    importBatchRepository as any,
    maintenanceRepository as any,
    equipmentService as any,
    usersService as any,
  );

  return { service, importBatchRepository, maintenanceRepository, equipmentService, usersService, prisma };
}

describe('MaintenanceImportService.previewUpload', () => {
  beforeEach(() => jest.clearAllMocks());

  it('baris dengan nomor ESPK sudah ada -> OK + NO_CHANGE (dilewati saat commit)', async () => {
    const { service, importBatchRepository, maintenanceRepository } = build();
    parseEspkWorkbookAsyncMock.mockResolvedValue([baseParsedRow()]);
    maintenanceRepository.findExistingSpkNumbers.mockResolvedValue(new Set(['SPK-001']));
    importBatchRepository.createBatchWithRows.mockResolvedValue({
      id: 'batch-1',
      filename: 'f.xlsx',
      totalRows: 1,
      okRows: 1,
      warningRows: 0,
      errorRows: 0,
      expiresAt: new Date(),
    });

    await service.previewUpload(Buffer.from(''), 'f.xlsx', 'user-1');

    const rows = importBatchRepository.createBatchWithRows.mock.calls[0][0].rows;
    expect(rows[0].severity).toBe('OK');
    expect(rows[0].action).toBe('NO_CHANGE');
  });

  it('baris baru dengan tag tidak ketemu di master -> WARNING (bukan ERROR), tetap bisa commit', async () => {
    const { service, importBatchRepository } = build();
    parseEspkWorkbookAsyncMock.mockResolvedValue([baseParsedRow({ tagNumberRaw: 'TAG-TIDAK-ADA' })]);
    importBatchRepository.createBatchWithRows.mockResolvedValue({
      id: 'batch-1',
      filename: 'f.xlsx',
      totalRows: 1,
      okRows: 0,
      warningRows: 1,
      errorRows: 0,
      expiresAt: new Date(),
    });

    await service.previewUpload(Buffer.from(''), 'f.xlsx', 'user-1');

    const rows = importBatchRepository.createBatchWithRows.mock.calls[0][0].rows;
    expect(rows[0].severity).toBe('WARNING');
    expect(rows[0].payload.missingFields).toEqual(expect.arrayContaining(['equipmentId', 'technicianId', 'failureCategory']));
  });

  it('baris dengan tag yang MATCH di master -> equipmentId terisi otomatis dari tagMap, sisanya tetap WARNING', async () => {
    const { service, importBatchRepository, equipmentService } = build();
    equipmentService.findAllActiveEquipmentByTagUpper.mockResolvedValue(
      new Map([['100-PT-201', { id: 'eq-1', tagNumber: '100-PT-201' }]]),
    );
    parseEspkWorkbookAsyncMock.mockResolvedValue([baseParsedRow()]);
    importBatchRepository.createBatchWithRows.mockResolvedValue({
      id: 'batch-1',
      filename: 'f.xlsx',
      totalRows: 1,
      okRows: 0,
      warningRows: 1,
      errorRows: 0,
      expiresAt: new Date(),
    });

    await service.previewUpload(Buffer.from(''), 'f.xlsx', 'user-1');

    const rows = importBatchRepository.createBatchWithRows.mock.calls[0][0].rows;
    expect(rows[0].payload.equipmentId).toBe('eq-1');
    // WARNING (bukan ERROR) karena technicianId & failureCategory belum ada (ESPK tidak punya data
    // ini) — baris tetap boleh di-commit, lihat describe('commitBatch') di bawah.
    expect(rows[0].severity).toBe('WARNING');
    expect(rows[0].payload.missingFields).toEqual(['technicianId', 'failureCategory']);
  });

  it('baris dengan Issued Date kosong (hard field) -> tetap ERROR, blokir commit', async () => {
    const { service, importBatchRepository } = build();
    parseEspkWorkbookAsyncMock.mockResolvedValue([baseParsedRow({ issuedAt: undefined })]);
    importBatchRepository.createBatchWithRows.mockResolvedValue({
      id: 'batch-1',
      filename: 'f.xlsx',
      totalRows: 1,
      okRows: 0,
      warningRows: 0,
      errorRows: 1,
      expiresAt: new Date(),
    });

    await service.previewUpload(Buffer.from(''), 'f.xlsx', 'user-1');

    const rows = importBatchRepository.createBatchWithRows.mock.calls[0][0].rows;
    expect(rows[0].severity).toBe('ERROR');
    expect(rows[0].payload.missingFields).toContain('maintenanceDate');
  });
});

describe('MaintenanceImportService.updateRow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('melengkapi equipmentId/technicianId/failureCategory -> severity jadi OK', async () => {
    const { service, importBatchRepository, equipmentService, usersService } = build();
    importBatchRepository.findBatchById.mockResolvedValue({ id: 'batch-1', entityType: 'CORRECTIVE_MAINTENANCE', status: 'VALIDATED', expiresAt: new Date(Date.now() + 1000000) });
    importBatchRepository.findRow.mockResolvedValue({
      rowNumber: 1,
      payload: { ...baseParsedRowPayload(), isDuplicate: false, equipmentId: null, technicianId: null, failureCategory: null, missingFields: [] },
    });
    equipmentService.findOne.mockResolvedValue({ id: 'eq-1', tagNumber: '100-PT-201' });
    usersService.findOne.mockResolvedValue({ id: 'tech-1', fullName: 'Budi' });
    importBatchRepository.updateRowAndRecount.mockImplementation((_b: string, rowNumber: number, data: any) => ({
      row: { rowNumber, severity: data.severity, messages: data.messages, payload: data.payload },
      batch: {},
    }));

    const result = await service.updateRow('batch-1', 1, { equipmentId: 'eq-1', technicianId: 'tech-1', failureCategory: 'INSTRUMENT' as any });

    expect(result.severity).toBe('OK');
    expect(result.messages).toEqual([]);
  });

  it('menolak edit kalau batch sudah bukan VALIDATED', async () => {
    const { service, importBatchRepository } = build();
    importBatchRepository.findBatchById.mockResolvedValue({ id: 'batch-1', entityType: 'CORRECTIVE_MAINTENANCE', status: 'COMMITTED', expiresAt: new Date(Date.now() + 1000000) });

    await expect(service.updateRow('batch-1', 1, {})).rejects.toThrow(ConflictException);
  });

  it('menolak edit baris yang sudah isDuplicate (NO_CHANGE)', async () => {
    const { service, importBatchRepository } = build();
    importBatchRepository.findBatchById.mockResolvedValue({ id: 'batch-1', entityType: 'CORRECTIVE_MAINTENANCE', status: 'VALIDATED', expiresAt: new Date(Date.now() + 1000000) });
    importBatchRepository.findRow.mockResolvedValue({ rowNumber: 1, payload: { isDuplicate: true } });

    await expect(service.updateRow('batch-1', 1, { equipmentId: 'eq-1' })).rejects.toThrow(BadRequestException);
  });

  it('melempar NotFoundException kalau batch bukan CORRECTIVE_MAINTENANCE / tidak ada', async () => {
    const { service, importBatchRepository } = build();
    importBatchRepository.findBatchById.mockResolvedValue(null);

    await expect(service.updateRow('batch-x', 1, {})).rejects.toThrow(NotFoundException);
  });
});

describe('MaintenanceImportService.commitBatch', () => {
  beforeEach(() => jest.clearAllMocks());

  it('menolak commit kalau masih ada baris ERROR', async () => {
    const { service, importBatchRepository } = build();
    importBatchRepository.findBatchById.mockResolvedValue({ id: 'batch-1', entityType: 'CORRECTIVE_MAINTENANCE', status: 'VALIDATED', errorRows: 1, expiresAt: new Date(Date.now() + 1000000) });

    await expect(service.commitBatch('batch-1', 'user-1')).rejects.toThrow(BadRequestException);
  });

  it('menolak commit kalau batch sudah COMMITTED sebelumnya', async () => {
    const { service, importBatchRepository } = build();
    importBatchRepository.findBatchById.mockResolvedValue({ id: 'batch-1', entityType: 'CORRECTIVE_MAINTENANCE', status: 'COMMITTED', errorRows: 0, expiresAt: new Date(Date.now() + 1000000) });

    await expect(service.commitBatch('batch-1', 'user-1')).rejects.toThrow(ConflictException);
  });

  it('melewati baris isDuplicate (NO_CHANGE) saat insert, hanya insert baris baru', async () => {
    const { service, importBatchRepository, prisma } = build();
    importBatchRepository.findBatchById.mockResolvedValue({ id: 'batch-1', entityType: 'CORRECTIVE_MAINTENANCE', status: 'VALIDATED', errorRows: 0, expiresAt: new Date(Date.now() + 1000000) });
    importBatchRepository.findCommittableRows.mockResolvedValue([
      { payload: { ...baseParsedRowPayload(), isDuplicate: true } },
      { payload: { ...baseParsedRowPayload(), isDuplicate: false, equipmentId: 'eq-1', technicianId: 'tech-1', failureCategory: 'INSTRUMENT' } },
    ]);
    prisma.equipment.findMany.mockResolvedValue([{ id: 'eq-1', areaId: 'area-1' }]);
    const createManyMock = jest.fn();
    prisma.$transaction.mockImplementation(async (fn: any) =>
      fn({ correctiveMaintenance: { createMany: createManyMock }, importBatch: { update: jest.fn() } }),
    );

    const result = await service.commitBatch('batch-1', 'user-1');

    expect(result.insertedCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(createManyMock).toHaveBeenCalledWith({
      data: expect.arrayContaining([expect.objectContaining({ areaId: 'area-1', equipmentId: 'eq-1', needsReview: false })]),
    });
  });

  it('commit baris WARNING (equipment/technician/failureCategory null) -> tetap insert dengan needsReview = true', async () => {
    const { service, importBatchRepository, prisma } = build();
    importBatchRepository.findBatchById.mockResolvedValue({ id: 'batch-1', entityType: 'CORRECTIVE_MAINTENANCE', status: 'VALIDATED', errorRows: 0, expiresAt: new Date(Date.now() + 1000000) });
    importBatchRepository.findCommittableRows.mockResolvedValue([
      { payload: { ...baseParsedRowPayload(), isDuplicate: false, equipmentId: null, technicianId: null, failureCategory: null } },
    ]);
    const createManyMock = jest.fn();
    prisma.$transaction.mockImplementation(async (fn: any) =>
      fn({ correctiveMaintenance: { createMany: createManyMock }, importBatch: { update: jest.fn() } }),
    );

    const result = await service.commitBatch('batch-1', 'user-1');

    expect(result.insertedCount).toBe(1);
    // equipment.findMany TIDAK dipanggil dengan id kosong — areaId tetap undefined (bukan error)
    expect(prisma.equipment.findMany).not.toHaveBeenCalled();
    expect(createManyMock).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          equipmentId: undefined,
          areaId: undefined,
          technicianId: undefined,
          failureCategory: undefined,
          needsReview: true,
        }),
      ],
    });
  });
});

describe('MaintenanceImportService.getLastImportInfo', () => {
  beforeEach(() => jest.clearAllMocks());

  it('null semua kalau belum pernah ada batch yang commit', async () => {
    const { service, importBatchRepository } = build();
    importBatchRepository.findLatestCommitted.mockResolvedValue(null);

    const result = await service.getLastImportInfo();

    expect(result).toEqual({ committedAt: null, filename: null, insertedCount: null, dateFrom: null, dateTo: null });
  });

  it('mengambil rentang tanggal dari record yang benar-benar ber-importBatchId ini (bukan batch.okRows)', async () => {
    const { service, importBatchRepository, maintenanceRepository } = build();
    const committedAt = new Date('2026-11-30T10:00:00Z');
    importBatchRepository.findLatestCommitted.mockResolvedValue({
      id: 'batch-1',
      committedAt,
      filename: 'Draft_SPK_30-11-2026.xlsx',
      totalRows: 72,
      okRows: 70,
      warningRows: 0,
      errorRows: 0,
    });
    maintenanceRepository.getImportedDateRange.mockResolvedValue({
      count: 68,
      dateFrom: new Date('2026-10-01'),
      dateTo: new Date('2026-11-28'),
    });

    const result = await service.getLastImportInfo();

    expect(maintenanceRepository.getImportedDateRange).toHaveBeenCalledWith('batch-1');
    expect(result).toMatchObject({ committedAt, filename: 'Draft_SPK_30-11-2026.xlsx', insertedCount: 68 });
  });
});

function baseParsedRowPayload() {
  return {
    sourceRowNumber: 3,
    subIndex: 1,
    subTotal: 1,
    spkNumber: 'SPK-001',
    area: 'Area A',
    unit: 'Unit 1',
    tagNumberRaw: '100-PT-201',
    priorityEspk: 'High',
    priority: 'HIGH',
    statusEspk: 'NEW',
    status: 'OPEN',
    problemDescription: 'Transmitter error',
    actionTaken: null,
    maintenanceDate: '2026-11-01',
    completionDate: null,
    reportedBy: 'budi',
    sikaNumber: null,
    equipmentTagMatched: null,
    technicianNameMatched: null,
    failureMode: null,
    missingFields: [],
  };
}

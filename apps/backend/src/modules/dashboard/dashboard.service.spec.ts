import { DashboardService } from './dashboard.service';

// getKpi murni fungsi kalkulasi di atas data dari repository — di-mock semua
// biar test fokus ke logika MTTR/MTBF/PM Compliance, bukan Prisma.
function buildRepository(opts: {
  failures?: any[];
  pmExecutions?: any[];
  areaLookup?: Map<string, { id: string; areaCode: string; areaName: string }>;
  equipmentList?: any[];
  maintenanceDatesInRange?: any[];
  pmExecutionDatesInRange?: any[];
  maintenanceCountByArea?: any[];
  pmExecutionCountByArea?: any[];
  pmExecutionDatesLastMonths?: any[];
  openMaintenanceIds?: Set<string>;
  overduePmIds?: Set<string>;
  instrumentNameLookup?: Map<string, { id: string; code: string; name: string }>;
}) {
  return {
    getFailuresInPeriod: jest.fn().mockResolvedValue(opts.failures ?? []),
    getPmExecutionsInPeriod: jest.fn().mockResolvedValue(opts.pmExecutions ?? []),
    getAreaLookup: jest.fn().mockResolvedValue(opts.areaLookup ?? new Map()),
    getInstrumentNameLookup: jest.fn().mockResolvedValue(opts.instrumentNameLookup ?? new Map()),
    getActiveEquipmentForHealthIndex: jest.fn().mockResolvedValue(opts.equipmentList ?? []),
    getMaintenanceDatesInRange: jest.fn().mockResolvedValue(opts.maintenanceDatesInRange ?? []),
    getPmExecutionDatesInRange: jest.fn().mockResolvedValue(opts.pmExecutionDatesInRange ?? []),
    getMaintenanceCountByArea: jest.fn().mockResolvedValue(opts.maintenanceCountByArea ?? []),
    getPmExecutionCountByArea: jest.fn().mockResolvedValue(opts.pmExecutionCountByArea ?? []),
    getMaintenanceCountByFailureCategory: jest.fn().mockResolvedValue([]),
    getPmComplianceCounts: jest.fn().mockResolvedValue({ completed: 0, inProgress: 0, pendingExecutions: [] }),
    getMaintenanceDatesLastMonths: jest.fn().mockResolvedValue([]),
    getPmExecutionDatesLastMonths: jest.fn().mockResolvedValue(opts.pmExecutionDatesLastMonths ?? []),
    getEquipmentCountByArea: jest.fn().mockResolvedValue([]),
    getEquipmentCountByType: jest.fn().mockResolvedValue([]),
    getEquipmentCountByStatus: jest.fn().mockResolvedValue([]),
    getEquipmentCountByCriticality: jest.fn().mockResolvedValue([]),
    getEquipmentForReadiness: jest.fn().mockResolvedValue(opts.equipmentList ?? []),
    getEquipmentIdsWithOpenMaintenance: jest.fn().mockResolvedValue(opts.openMaintenanceIds ?? new Set()),
    getEquipmentIdsWithOverduePm: jest.fn().mockResolvedValue(opts.overduePmIds ?? new Set()),
  };
}

const AREA_A = { id: 'area-1', areaCode: 'AREA-A', areaName: 'Area A' };

describe('DashboardService.getKpi', () => {
  it('MTTR = rata-rata downtimeHours dari kejadian gagal yang completed', async () => {
    const failures = [
      {
        maintenanceDate: new Date('2026-01-05'),
        downtimeHours: 4,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
      {
        maintenanceDate: new Date('2026-02-05'),
        downtimeHours: 2,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
    ];
    const repo = buildRepository({ failures, areaLookup: new Map([[AREA_A.id, AREA_A]]) });
    const service = new DashboardService(repo as any);

    const result = await service.getKpi(12);

    expect(result.overall.mttr).toBe(3); // (4+2)/2
    expect(result.overall.totalFailures).toBe(2);
  });

  it('MTTR mengabaikan kejadian tanpa downtimeHours (null)', async () => {
    const failures = [
      {
        maintenanceDate: new Date('2026-01-05'),
        downtimeHours: null,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
      {
        maintenanceDate: new Date('2026-02-05'),
        downtimeHours: 6,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
    ];
    const repo = buildRepository({ failures, areaLookup: new Map([[AREA_A.id, AREA_A]]) });
    const service = new DashboardService(repo as any);

    const result = await service.getKpi(12);

    expect(result.overall.mttr).toBe(6); // hanya 1 data valid, bukan (0+6)/2
  });

  it('MTBF = rata-rata interval hari antar kegagalan berurutan per equipment', async () => {
    const failures = [
      {
        maintenanceDate: new Date('2026-01-01'),
        downtimeHours: 1,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
      {
        maintenanceDate: new Date('2026-01-11'), // +10 hari
        downtimeHours: 1,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
      {
        maintenanceDate: new Date('2026-01-21'), // +10 hari lagi
        downtimeHours: 1,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
    ];
    const repo = buildRepository({ failures, areaLookup: new Map([[AREA_A.id, AREA_A]]) });
    const service = new DashboardService(repo as any);

    const result = await service.getKpi(12);

    expect(result.overall.mtbf).toBe(10);
    expect(result.byInstrument[0].mtbf).toBe(10);
  });

  it('MTBF null kalau equipment cuma punya 1 kejadian gagal dalam periode', async () => {
    const failures = [
      {
        maintenanceDate: new Date('2026-01-01'),
        downtimeHours: 1,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
    ];
    const repo = buildRepository({ failures, areaLookup: new Map([[AREA_A.id, AREA_A]]) });
    const service = new DashboardService(repo as any);

    const result = await service.getKpi(12);

    expect(result.overall.mtbf).toBeNull();
  });

  it('PM Compliance Rate = completed / total eksekusi PM dalam periode', async () => {
    const pmExecutions = [
      { status: 'COMPLETED', equipmentId: 'eq-1', equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id } },
      { status: 'COMPLETED', equipmentId: 'eq-1', equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id } },
      { status: 'PENDING', equipmentId: 'eq-1', equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id } },
      { status: 'PENDING', equipmentId: 'eq-1', equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id } },
    ];
    const repo = buildRepository({ pmExecutions, areaLookup: new Map([[AREA_A.id, AREA_A]]) });
    const service = new DashboardService(repo as any);

    const result = await service.getKpi(12);

    expect(result.overall.pmComplianceRate).toBe(50);
    expect(result.overall.totalPmScheduled).toBe(4);
  });

  it('pmComplianceRate null kalau tidak ada PM terjadwal sama sekali dalam periode', async () => {
    const repo = buildRepository({});
    const service = new DashboardService(repo as any);

    const result = await service.getKpi(12);

    expect(result.overall.pmComplianceRate).toBeNull();
    expect(result.overall.mttr).toBeNull();
    expect(result.overall.mtbf).toBeNull();
  });

  it('mengelompokkan hasil per Area dan per Instrument secara terpisah dari overall', async () => {
    const AREA_B = { id: 'area-2', areaCode: 'AREA-B', areaName: 'Area B' };
    const failures = [
      {
        maintenanceDate: new Date('2026-01-01'),
        downtimeHours: 2,
        equipmentId: 'eq-1',
        equipment: { tagNumber: 'PT-001', service: 'Pressure', areaId: AREA_A.id },
      },
      {
        maintenanceDate: new Date('2026-01-02'),
        downtimeHours: 8,
        equipmentId: 'eq-2',
        equipment: { tagNumber: 'FT-001', service: 'Flow', areaId: AREA_B.id },
      },
    ];
    const repo = buildRepository({
      failures,
      areaLookup: new Map([
        [AREA_A.id, AREA_A],
        [AREA_B.id, AREA_B],
      ]),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getKpi(12);

    expect(result.overall.mttr).toBe(5); // (2+8)/2
    expect(result.byArea).toHaveLength(2);
    expect(result.byArea.find((a) => a.areaCode === 'AREA-A')?.mttr).toBe(2);
    expect(result.byArea.find((a) => a.areaCode === 'AREA-B')?.mttr).toBe(8);
    expect(result.byInstrument).toHaveLength(2);
  });

  it('default rentang 12 bulan kalau parameter months tidak dikirim', async () => {
    const repo = buildRepository({});
    const service = new DashboardService(repo as any);

    const result = await service.getKpi();

    expect(result.period.months).toBe(12);
  });
});

describe('DashboardService.getHealthIndex', () => {
  const eqReliable = { id: 'eq-good', tagNumber: 'PT-GOOD', service: 'Pressure', areaId: AREA_A.id, criticality: 'MEDIUM' };
  const eqPoor = { id: 'eq-poor', tagNumber: 'PT-POOR', service: 'Pressure', areaId: AREA_A.id, criticality: 'MEDIUM' };
  const eqIdle = { id: 'eq-idle', tagNumber: 'PT-IDLE', service: 'Pressure', areaId: AREA_A.id, criticality: 'MEDIUM' };

  it('equipment tanpa riwayat kegagalan ditandai INSUFFICIENT_DATA, bukan skor tinggi', async () => {
    const repo = buildRepository({
      equipmentList: [eqIdle],
      failures: [],
      areaLookup: new Map([[AREA_A.id, AREA_A]]),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getHealthIndex(12);

    expect(result.items).toHaveLength(1);
    expect(result.items[0].category).toBe('INSUFFICIENT_DATA');
    expect(result.items[0].healthScore).toBeNull();
    expect(result.summary.insufficientData).toBe(1);
  });

  it('equipment dengan MTTR & failure count lebih buruk dari peer mendapat skor lebih rendah', async () => {
    const failures = [
      // eq-good: 1 kejadian, downtime kecil
      {
        maintenanceDate: new Date('2026-01-05'),
        downtimeHours: 1,
        equipmentId: 'eq-good',
        equipment: { tagNumber: 'PT-GOOD', service: 'Pressure', areaId: AREA_A.id },
      },
      // eq-poor: 3 kejadian, downtime besar
      {
        maintenanceDate: new Date('2026-01-05'),
        downtimeHours: 10,
        equipmentId: 'eq-poor',
        equipment: { tagNumber: 'PT-POOR', service: 'Pressure', areaId: AREA_A.id },
      },
      {
        maintenanceDate: new Date('2026-02-05'),
        downtimeHours: 12,
        equipmentId: 'eq-poor',
        equipment: { tagNumber: 'PT-POOR', service: 'Pressure', areaId: AREA_A.id },
      },
      {
        maintenanceDate: new Date('2026-03-05'),
        downtimeHours: 9,
        equipmentId: 'eq-poor',
        equipment: { tagNumber: 'PT-POOR', service: 'Pressure', areaId: AREA_A.id },
      },
    ];
    const repo = buildRepository({
      equipmentList: [eqReliable, eqPoor],
      failures,
      areaLookup: new Map([[AREA_A.id, AREA_A]]),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getHealthIndex(12);

    const good = result.items.find((i) => i.equipmentId === 'eq-good')!;
    const poor = result.items.find((i) => i.equipmentId === 'eq-poor')!;

    expect(good.hasEnoughData).toBe(true);
    expect(poor.hasEnoughData).toBe(true);
    expect(good.healthScore!).toBeGreaterThan(poor.healthScore!);
    // Item terurut dari skor paling rendah (paling urgent) dulu
    expect(result.items[0].equipmentId).toBe('eq-poor');
  });

  it('criticality HIGH memperberat skor akhir dibanding LOW untuk performa reliability yang identik', async () => {
    const failuresFor = (equipmentId: string) => [
      { maintenanceDate: new Date('2026-01-01'), downtimeHours: 5, equipmentId, equipment: { tagNumber: equipmentId, service: 'X', areaId: AREA_A.id } },
      { maintenanceDate: new Date('2026-02-01'), downtimeHours: 5, equipmentId, equipment: { tagNumber: equipmentId, service: 'X', areaId: AREA_A.id } },
    ];
    const eqHigh = { id: 'eq-high', tagNumber: 'eq-high', service: 'X', areaId: AREA_A.id, criticality: 'HIGH' };
    const eqLow = { id: 'eq-low', tagNumber: 'eq-low', service: 'X', areaId: AREA_A.id, criticality: 'LOW' };

    const repo = buildRepository({
      equipmentList: [eqHigh, eqLow],
      failures: [...failuresFor('eq-high'), ...failuresFor('eq-low')],
      areaLookup: new Map([[AREA_A.id, AREA_A]]),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getHealthIndex(12);

    const high = result.items.find((i) => i.equipmentId === 'eq-high')!;
    const low = result.items.find((i) => i.equipmentId === 'eq-low')!;

    // Base reliability score sama persis (data identik) tapi HIGH criticality
    // harus menghasilkan skor akhir <= LOW criticality kalau base score < 100.
    expect(high.healthScore!).toBeLessThanOrEqual(low.healthScore!);
  });

  it('kategori mengikuti threshold skor (GOOD/FAIR/POOR/CRITICAL)', async () => {
    // Satu-satunya equipment scorable -> otomatis jadi percentile terbaik (skor 100)
    const repo = buildRepository({
      equipmentList: [eqReliable],
      failures: [
        {
          maintenanceDate: new Date('2026-01-01'),
          downtimeHours: 1,
          equipmentId: 'eq-good',
          equipment: { tagNumber: 'PT-GOOD', service: 'Pressure', areaId: AREA_A.id },
        },
      ],
      areaLookup: new Map([[AREA_A.id, AREA_A]]),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getHealthIndex(12);

    expect(result.items[0].category).toBe('GOOD');
    expect(result.items[0].healthScore).toBe(100);
  });
});

// Regresi untuk fix "dashboard cuma hitung Corrective, Preventive hilang" —
// getTrend() untuk tab "Aktivitas Maintenance" harus menggabung CorrectiveMaintenance
// + PmPeriodExecution untuk metric total/open/completed (in_progress sengaja CM-only,
// PM cuma punya status PENDING/COMPLETED).
describe('DashboardService.getTrend — gabungan Corrective + Preventive', () => {
  const from = new Date('2026-11-01');
  const to = new Date('2026-11-30');

  it('maintenance_total = jumlah CM + PM pada tanggal yang sama', async () => {
    const repo = buildRepository({
      maintenanceDatesInRange: [{ maintenanceDate: new Date('2026-11-10') }],
      pmExecutionDatesInRange: [{ pmPeriod: { plannedDate: new Date('2026-11-10') } }, { pmPeriod: { plannedDate: new Date('2026-11-15') } }],
    });
    const service = new DashboardService(repo as any);

    const points = await service.getTrend('maintenance_total', from, to);

    expect(points.find((p) => p.date === '2026-11-10')?.value).toBe(2); // 1 CM + 1 PM
    expect(points.find((p) => p.date === '2026-11-15')?.value).toBe(1); // 1 PM
    expect(repo.getMaintenanceDatesInRange).toHaveBeenCalledWith(from, to);
    expect(repo.getPmExecutionDatesInRange).toHaveBeenCalledWith(from, to);
  });

  it('maintenance_open = CM status OPEN + PM status PENDING', async () => {
    const repo = buildRepository({});
    const service = new DashboardService(repo as any);

    await service.getTrend('maintenance_open', from, to);

    expect(repo.getMaintenanceDatesInRange).toHaveBeenCalledWith(from, to, 'OPEN');
    expect(repo.getPmExecutionDatesInRange).toHaveBeenCalledWith(from, to, 'PENDING');
  });

  it('maintenance_completed = CM status COMPLETED + PM status COMPLETED', async () => {
    const repo = buildRepository({});
    const service = new DashboardService(repo as any);

    await service.getTrend('maintenance_completed', from, to);

    expect(repo.getMaintenanceDatesInRange).toHaveBeenCalledWith(from, to, 'COMPLETED');
    expect(repo.getPmExecutionDatesInRange).toHaveBeenCalledWith(from, to, 'COMPLETED');
  });

  // Sebelum 29 Nov 2026 metric ini CM-only (PmPeriodExecution waktu itu belum punya status
  // IN_PROGRESS). Sejak Fase 1 (status IN_PROGRESS ditambahkan), PM ikut digabung di sini
  // juga — konsisten dengan maintenance_total/open/completed.
  it('maintenance_in_progress = CM status IN_PROGRESS + PM status IN_PROGRESS', async () => {
    const repo = buildRepository({
      maintenanceDatesInRange: [{ maintenanceDate: new Date('2026-11-10') }],
      pmExecutionDatesInRange: [{ pmPeriod: { plannedDate: new Date('2026-11-10') } }],
    });
    const service = new DashboardService(repo as any);

    const points = await service.getTrend('maintenance_in_progress', from, to);

    expect(repo.getMaintenanceDatesInRange).toHaveBeenCalledWith(from, to, 'IN_PROGRESS');
    expect(repo.getPmExecutionDatesInRange).toHaveBeenCalledWith(from, to, 'IN_PROGRESS');
    expect(points.find((p) => p.date === '2026-11-10')?.value).toBe(2); // 1 CM + 1 PM
  });

  it('source=corrective -> skip query PM sama sekali', async () => {
    const repo = buildRepository({
      maintenanceDatesInRange: [{ maintenanceDate: new Date('2026-11-10') }],
    });
    const service = new DashboardService(repo as any);

    const points = await service.getTrend('maintenance_total', from, to, 'corrective');

    expect(points.find((p) => p.date === '2026-11-10')?.value).toBe(1);
    expect(repo.getPmExecutionDatesInRange).not.toHaveBeenCalled();
  });

  it('source=preventive -> skip query CM sama sekali (termasuk utk maintenance_in_progress)', async () => {
    const repo = buildRepository({
      pmExecutionDatesInRange: [{ pmPeriod: { plannedDate: new Date('2026-11-12') } }],
    });
    const service = new DashboardService(repo as any);

    const totalPoints = await service.getTrend('maintenance_total', from, to, 'preventive');
    expect(totalPoints.find((p) => p.date === '2026-11-12')?.value).toBe(1);
    expect(repo.getMaintenanceDatesInRange).not.toHaveBeenCalled();

    const inProgressPoints = await service.getTrend('maintenance_in_progress', from, to, 'preventive');
    expect(inProgressPoints.find((p) => p.date === '2026-11-12')?.value).toBe(1); // PM IN_PROGRESS ikut terhitung
    expect(repo.getMaintenanceDatesInRange).not.toHaveBeenCalled();
  });

  // Regresi bug "tren Preventive flat 0 padahal datanya ada": PM yang sudah COMPLETED
  // di-bucket berdasarkan executionDate (tanggal aktual dikerjakan), BUKAN
  // pmPeriod.plannedDate (tanggal rencana periode, bisa jauh di luar rentang chart).
  it('PM COMPLETED di-bucket pakai executionDate, bukan plannedDate periode', async () => {
    const repo = buildRepository({
      pmExecutionDatesInRange: [
        // plannedDate periode di luar rentang 1-30 Nov, tapi executionDate (aktual
        // dikerjakan) di dalam rentang -> harus tetap terhitung tanggal 10 Nov.
        { executionDate: new Date('2026-11-10'), pmPeriod: { plannedDate: new Date('2026-09-01') } },
      ],
    });
    const service = new DashboardService(repo as any);

    const points = await service.getTrend('maintenance_total', from, to, 'preventive');

    expect(points.find((p) => p.date === '2026-11-10')?.value).toBe(1);
  });

  it('PM PENDING (belum ada executionDate) tetap fallback ke plannedDate', async () => {
    const repo = buildRepository({
      pmExecutionDatesInRange: [{ executionDate: null, pmPeriod: { plannedDate: new Date('2026-11-20') } }],
    });
    const service = new DashboardService(repo as any);

    const points = await service.getTrend('maintenance_open', from, to, 'preventive');

    expect(points.find((p) => p.date === '2026-11-20')?.value).toBe(1);
  });
});

describe('DashboardService.getCharts — Maintenance by Area, Corrective & Preventive terpisah', () => {
  it('correctiveCount & preventiveCount per areaCode tetap terpisah (bukan dijumlah), diurutkan total terbesar', async () => {
    const repo = buildRepository({
      maintenanceCountByArea: [
        { areaCode: 'AR-01', areaName: 'Area 1', count: 5 },
        { areaCode: 'AR-02', areaName: 'Area 2', count: 2 },
      ],
      pmExecutionCountByArea: [
        { areaCode: 'AR-01', areaName: 'Area 1', count: 3 },
        { areaCode: 'AR-03', areaName: 'Area 3', count: 1 },
      ],
    });
    const service = new DashboardService(repo as any);

    const result = await service.getCharts();

    expect(result.maintenanceByArea).toEqual([
      { areaCode: 'AR-01', areaName: 'Area 1', correctiveCount: 5, preventiveCount: 3 }, // total 8, terbesar
      { areaCode: 'AR-02', areaName: 'Area 2', correctiveCount: 2, preventiveCount: 0 }, // CM-only
      { areaCode: 'AR-03', areaName: 'Area 3', correctiveCount: 0, preventiveCount: 1 }, // PM-only
    ]);
  });

  it('source=corrective -> skip query PM sama sekali, preventiveCount 0 di semua area', async () => {
    const repo = buildRepository({
      maintenanceCountByArea: [{ areaCode: 'AR-01', areaName: 'Area 1', count: 5 }],
      pmExecutionCountByArea: [{ areaCode: 'AR-01', areaName: 'Area 1', count: 3 }],
    });
    const service = new DashboardService(repo as any);

    const result = await service.getCharts(undefined, undefined, 'corrective');

    expect(repo.getPmExecutionCountByArea).not.toHaveBeenCalled();
    expect(result.maintenanceByArea).toEqual([{ areaCode: 'AR-01', areaName: 'Area 1', correctiveCount: 5, preventiveCount: 0 }]);
  });

  it('source=preventive -> skip query CM sama sekali, correctiveCount 0 di semua area', async () => {
    const repo = buildRepository({
      maintenanceCountByArea: [{ areaCode: 'AR-01', areaName: 'Area 1', count: 5 }],
      pmExecutionCountByArea: [{ areaCode: 'AR-01', areaName: 'Area 1', count: 3 }],
    });
    const service = new DashboardService(repo as any);

    const result = await service.getCharts(undefined, undefined, 'preventive');

    expect(repo.getMaintenanceCountByArea).not.toHaveBeenCalled();
    expect(result.maintenanceByArea).toEqual([{ areaCode: 'AR-01', areaName: 'Area 1', correctiveCount: 0, preventiveCount: 3 }]);
  });
});

describe('DashboardService.getCharts — filter tanggal (DateRangePicker)', () => {
  it('meneruskan from/to ke chart berbasis kejadian (Area, Failure Category), TAPI TIDAK ke PM Compliance & Sebaran Equipment', async () => {
    const repo = buildRepository({});
    const service = new DashboardService(repo as any);
    const from = new Date('2026-10-01');
    const to = new Date('2026-10-31T23:59:59.999');

    await service.getCharts(from, to);

    expect(repo.getMaintenanceCountByArea).toHaveBeenCalledWith(from, to);
    expect(repo.getPmExecutionCountByArea).toHaveBeenCalledWith(from, to);
    expect(repo.getMaintenanceCountByFailureCategory).toHaveBeenCalledWith(from, to);
    // Snapshot kondisi saat ini — sengaja tidak menerima argumen tanggal sama sekali.
    expect(repo.getPmComplianceCounts).toHaveBeenCalledWith();
    expect(repo.getEquipmentCountByArea).toHaveBeenCalledWith();
  });

  it('tanpa from/to (default) tetap jalan seperti semula — backward compatible', async () => {
    const repo = buildRepository({});
    const service = new DashboardService(repo as any);

    await service.getCharts();

    expect(repo.getMaintenanceCountByArea).toHaveBeenCalledWith(undefined, undefined);
    expect(repo.getPmExecutionCountByArea).toHaveBeenCalledWith(undefined, undefined);
  });
});

// Fase 4 (30 Nov 2026): maintenanceByMonth dipecah jadi 2 angka terpisah per bulan
// (correctiveCount/preventiveCount, sebelumnya 1 angka "count" gabungan) supaya chart
// trend bisa menggambar 2 line berbeda warna. PM dihitung dari executionDate (tanggal
// AKTUAL equipment dikerjakan), bukan pmPeriod.plannedDate.
describe('DashboardService.getCharts — maintenanceByMonth terpisah Corrective/Preventive', () => {
  it('correctiveCount dari maintenanceDate, preventiveCount dari executionDate (bulan berjalan)', async () => {
    const now = new Date();
    const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const repo = buildRepository({});
    (repo.getMaintenanceDatesLastMonths as jest.Mock).mockResolvedValue([
      { maintenanceDate: now },
      { maintenanceDate: now },
    ]);
    (repo.getPmExecutionDatesLastMonths as jest.Mock).mockResolvedValue([{ executionDate: now }]);
    const service = new DashboardService(repo as any);

    const result = await service.getCharts();

    const bucket = result.maintenanceByMonth.find((m) => m.month === thisMonthKey);
    expect(bucket).toEqual({ month: thisMonthKey, correctiveCount: 2, preventiveCount: 1 });
    // 12 bulan terakhir, zero-fill — bulan lain tetap 0, bukan hilang dari array.
    expect(result.maintenanceByMonth).toHaveLength(12);
    expect(result.maintenanceByMonth.every((m) => m.correctiveCount >= 0 && m.preventiveCount >= 0)).toBe(true);
  });

  it('PM yang masih PENDING (executionDate null) tidak ikut terhitung di bulan manapun', async () => {
    const repo = buildRepository({});
    (repo.getPmExecutionDatesLastMonths as jest.Mock).mockResolvedValue([{ executionDate: null }]);
    const service = new DashboardService(repo as any);

    const result = await service.getCharts();

    expect(result.maintenanceByMonth.reduce((sum, m) => sum + m.preventiveCount, 0)).toBe(0);
  });
});

// Bucket `inProgress` ditambahkan 29 Nov 2026 seiring PmExecutionStatus.IN_PROGRESS —
// sebelumnya pmCompliance cuma punya completed/pendingOnTime/overdue.
describe('DashboardService.getCharts — pmCompliance menyertakan bucket inProgress', () => {
  it('meneruskan completed & inProgress dari repository apa adanya', async () => {
    const repo = buildRepository({});
    (repo.getPmComplianceCounts as jest.Mock).mockResolvedValue({
      completed: 7,
      inProgress: 3,
      pendingExecutions: [],
    });
    const service = new DashboardService(repo as any);

    const result = await service.getCharts();

    expect(result.pmCompliance).toEqual({ completed: 7, inProgress: 3, pendingOnTime: 0, overdue: 0 });
  });
});

describe('DashboardService.getReadiness', () => {
  const AREA_A = { id: 'area-1', areaCode: 'AREA-A', areaName: 'Area A' };
  const areaLookup = new Map([[AREA_A.id, AREA_A]]);
  const ITYPE_FLOW = { id: 'itype-flow', code: 'FT', name: 'Flow Transmitter' };
  const ITYPE_LEVEL = { id: 'itype-level', code: 'LT', name: 'Level Transmitter' };
  const instrumentNameLookup = new Map([
    [ITYPE_FLOW.id, ITYPE_FLOW],
    [ITYPE_LEVEL.id, ITYPE_LEVEL],
  ]);

  function equip(overrides: Partial<Record<string, unknown>> = {}) {
    return {
      id: 'eq-1',
      tagNumber: 'PT-001',
      service: 'Pressure Transmitter',
      areaId: AREA_A.id,
      instrumentNameId: ITYPE_FLOW.id,
      criticality: 'MEDIUM',
      status: 'ACTIVE',
      conditionStatus: 'GOOD',
      conditionNote: null,
      ...overrides,
    };
  }

  it('Active + GOOD + tidak ada CM/PM overdue -> READY', async () => {
    const repo = buildRepository({ equipmentList: [equip()], areaLookup, instrumentNameLookup });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.summary).toMatchObject({ ready: 1, down: 0, degraded: 0, maintenanceRequired: 0, standby: 0 });
    expect(result.items).toHaveLength(0); // READY tidak masuk drill-down
  });

  it('Standby + GOOD -> STANDBY, dikeluarkan dari denominator readinessPercent', async () => {
    const repo = buildRepository({ equipmentList: [equip({ status: 'STANDBY' })], areaLookup });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.summary.standby).toBe(1);
    expect(result.summary.readinessPercent).toBeNull(); // denom (ready+mr+degraded+down) = 0
  });

  it('OUT_OF_SERVICE -> DOWN dengan alasan "Out of Service"', async () => {
    const repo = buildRepository({ equipmentList: [equip({ status: 'OUT_OF_SERVICE' })], areaLookup });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.items[0]).toMatchObject({ category: 'DOWN', reason: 'Out of Service' });
  });

  it('Active tapi ada CM terbuka -> DOWN dengan alasan CM', async () => {
    const repo = buildRepository({
      equipmentList: [equip()],
      areaLookup,
      openMaintenanceIds: new Set(['eq-1']),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.items[0]).toMatchObject({ category: 'DOWN', reason: 'Ada corrective maintenance terbuka' });
  });

  it('OUT_OF_SERVICE SEKALIGUS ada CM terbuka -> DOWN dengan alasan gabungan', async () => {
    const repo = buildRepository({
      equipmentList: [equip({ status: 'OUT_OF_SERVICE' })],
      areaLookup,
      openMaintenanceIds: new Set(['eq-1']),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.items[0].reason).toBe('Out of Service & ada corrective maintenance terbuka');
  });

  it('PM overdue (tanpa Down) -> DEGRADED, prioritas di atas conditionStatus', async () => {
    const repo = buildRepository({
      equipmentList: [equip({ conditionStatus: 'MAINTENANCE_REQUIRED' })],
      areaLookup,
      overduePmIds: new Set(['eq-1']),
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    // PM overdue menang atas conditionStatus != GOOD, sesuai desain prioritas.
    expect(result.items[0].category).toBe('DEGRADED');
  });

  it('conditionStatus MAINTENANCE_REQUIRED (tanpa Down/Degraded) -> kategori Maintenance Required, reason pakai conditionNote', async () => {
    const repo = buildRepository({
      equipmentList: [equip({ conditionStatus: 'MAINTENANCE_REQUIRED', conditionNote: 'Indikasi korosi housing' })],
      areaLookup,
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.items[0]).toMatchObject({
      category: 'MAINTENANCE_REQUIRED',
      reason: 'Maintenance Required: Indikasi korosi housing',
    });
  });

  it('conditionStatus OUT_OF_SPECIFICATION tanpa note -> reason label saja', async () => {
    const repo = buildRepository({
      equipmentList: [equip({ conditionStatus: 'OUT_OF_SPECIFICATION' })],
      areaLookup,
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.items[0]).toMatchObject({ category: 'MAINTENANCE_REQUIRED', reason: 'Out of Specification' });
  });

  it('byInstrumentType dikelompokkan per master Instrument Name, bukan per equipment', async () => {
    const repo = buildRepository({
      equipmentList: [
        equip({ id: 'eq-flow-1', instrumentNameId: ITYPE_FLOW.id, status: 'OUT_OF_SERVICE' }), // DOWN
        equip({ id: 'eq-flow-2', instrumentNameId: ITYPE_FLOW.id }), // READY
        equip({ id: 'eq-level-1', instrumentNameId: ITYPE_LEVEL.id }), // READY
      ],
      areaLookup,
      instrumentNameLookup,
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    const flow = result.byInstrumentType.find((t) => t.code === 'FT');
    const level = result.byInstrumentType.find((t) => t.code === 'LT');
    expect(flow).toMatchObject({ name: 'Flow Transmitter', ready: 1, down: 1, readinessPercent: 50 });
    expect(level).toMatchObject({ name: 'Level Transmitter', ready: 1, down: 0, readinessPercent: 100 });
  });

  it('byInstrumentType & byArea diurutkan readinessPercent ascending (paling buruk duluan)', async () => {
    const AREA_B = { id: 'area-2', areaCode: 'AREA-B', areaName: 'Area B' };
    const repo = buildRepository({
      equipmentList: [
        equip({ id: 'eq-a-down', areaId: AREA_A.id, instrumentNameId: ITYPE_FLOW.id, status: 'OUT_OF_SERVICE' }),
        equip({ id: 'eq-b-ready', areaId: AREA_B.id, instrumentNameId: ITYPE_LEVEL.id }),
      ],
      areaLookup: new Map([
        [AREA_A.id, AREA_A],
        [AREA_B.id, AREA_B],
      ]),
      instrumentNameLookup,
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.byArea.map((a) => a.areaCode)).toEqual(['AREA-A', 'AREA-B']);
    expect(result.byInstrumentType.map((t) => t.code)).toEqual(['FT', 'LT']);
    expect((result as any).byCriticality).toBeUndefined();
  });

  it('drill-down items diurutkan: Down dulu, baru Degraded/Maintenance Required, lalu by criticality', async () => {
    const repo = buildRepository({
      equipmentList: [
        equip({ id: 'eq-mr', criticality: 'HIGH', conditionStatus: 'MAINTENANCE_REQUIRED' }),
        equip({ id: 'eq-down-low', criticality: 'LOW', status: 'OUT_OF_SERVICE' }),
        equip({ id: 'eq-down-high', criticality: 'HIGH', status: 'OUT_OF_SERVICE' }),
      ],
      areaLookup,
      instrumentNameLookup,
    });
    const service = new DashboardService(repo as any);

    const result = await service.getReadiness();

    expect(result.items.map((i) => i.equipmentId)).toEqual(['eq-down-high', 'eq-down-low', 'eq-mr']);
  });
});

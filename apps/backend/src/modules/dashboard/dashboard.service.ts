import { Injectable } from '@nestjs/common';
import { ConditionStatus, Criticality, EquipmentStatus } from '@prisma/client';
import { DashboardRepository } from './dashboard.repository';
import type { TrendMetric, TrendSource } from './dto/get-trend-query.dto';

const TREND_MONTHS = 12;
const LATEST_MAINTENANCE_TAKE = 10;
const UPCOMING_PM_TAKE = 5;
const DEFAULT_KPI_MONTHS = 12;

interface KpiAccumulator {
  key: string;
  label: string;
  sublabel?: string;
  downtimeSum: number;
  downtimeCount: number;
  failureDates: Date[];
  pmCompleted: number;
  pmTotal: number;
}

interface KpiResult {
  mttr: number | null;
  mtbf: number | null;
  pmComplianceRate: number | null;
  totalFailures: number;
  totalPmScheduled: number;
}

function msPerDay() {
  return 1000 * 60 * 60 * 24;
}

// MTBF = rata-rata interval (hari) antar kegagalan berurutan, dihitung dari
// tanggal-tanggal kegagalan yang sudah terurut ascending. Butuh minimal 2
// kejadian dalam periode — kalau kurang dari itu, MTBF dianggap belum bisa
// dihitung (null), bukan 0.
function computeMtbfDays(sortedDates: Date[]): number | null {
  if (sortedDates.length < 2) return null;
  let totalGapDays = 0;
  for (let i = 1; i < sortedDates.length; i++) {
    totalGapDays += (sortedDates[i].getTime() - sortedDates[i - 1].getTime()) / msPerDay();
  }
  return totalGapDays / (sortedDates.length - 1);
}

function round1(value: number | null): number | null {
  return value === null ? null : Math.round(value * 10) / 10;
}

type HealthCategory = 'GOOD' | 'FAIR' | 'POOR' | 'CRITICAL';

interface HealthIndexItem {
  equipmentId: string;
  tagNumber: string;
  service: string;
  areaCode: string;
  areaName?: string;
  criticality: 'HIGH' | 'MEDIUM' | 'LOW';
  mttr: number | null;
  mtbf: number | null;
  totalFailures: number;
  hasEnoughData: boolean;
  healthScore: number | null;
  category: HealthCategory | 'INSUFFICIENT_DATA';
}

// Criticality memperbesar/memperkecil dampak dari "kekurangan" reliability
// terhadap skor akhir — bukan komponen skor terpisah. Instrument HIGH
// criticality dengan performa sama seperti instrument LOW criticality akan
// mendapat skor akhir lebih rendah (lebih mendesak untuk diperhatikan).
const CRITICALITY_DEFICIT_FACTOR: Record<'HIGH' | 'MEDIUM' | 'LOW', number> = {
  HIGH: 1.2,
  MEDIUM: 1.0,
  LOW: 0.8,
};

function categorize(score: number): HealthCategory {
  if (score >= 85) return 'GOOD';
  if (score >= 70) return 'FAIR';
  if (score >= 50) return 'POOR';
  return 'CRITICAL';
}

// Percentile rank sederhana (0 = terbaik di populasi, 1 = terburuk) dipakai
// untuk menormalkan MTTR/MTBF/failure count ke skala 0-100 relatif terhadap
// instrument lain di plant yang sama — karena kita belum punya angka acuan
// industri baku untuk plant ini.
function percentileScoreAscendingIsBad(values: number[], value: number): number {
  // dipakai untuk metrik yang "makin besar makin buruk" (MTTR, failure count)
  if (values.length <= 1) return 100;
  const worseOrEqualCount = values.filter((v) => v <= value).length - 1; // exclude diri sendiri
  const rank = worseOrEqualCount / (values.length - 1); // 0 = paling kecil/baik, 1 = paling besar/buruk
  return Math.round((1 - rank) * 100);
}

function percentileScoreAscendingIsGood(values: number[], value: number): number {
  // dipakai untuk metrik yang "makin besar makin baik" (MTBF)
  if (values.length <= 1) return 100;
  const worseOrEqualCount = values.filter((v) => v <= value).length - 1;
  const rank = worseOrEqualCount / (values.length - 1); // 0 = paling kecil/buruk, 1 = paling besar/baik
  return Math.round(rank * 100);
}

function finalizeKpi(acc: KpiAccumulator): KpiResult {
  const sortedDates = [...acc.failureDates].sort((a, b) => a.getTime() - b.getTime());
  return {
    mttr: round1(acc.downtimeCount > 0 ? acc.downtimeSum / acc.downtimeCount : null),
    mtbf: round1(computeMtbfDays(sortedDates)),
    pmComplianceRate: round1(acc.pmTotal > 0 ? (acc.pmCompleted / acc.pmTotal) * 100 : null),
    totalFailures: acc.failureDates.length,
    totalPmScheduled: acc.pmTotal,
  };
}

type DerivedPeriodStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';

// Mengikuti logika deriveStatus di PmPeriodsService (pm-periods.service.ts) —
// disalin di sini (bukan di-import) supaya Dashboard tidak perlu bergantung
// pada module PM Periods hanya untuk 1 fungsi murni ini.
// `resolved` = completed + cancelled, lihat catatan di pm-periods.service.ts.
function derivePeriodStatus(plannedDate: Date, total: number, resolved: number): DerivedPeriodStatus {
  if (total > 0 && resolved === total) return 'COMPLETED';
  const isPastDue = plannedDate.getTime() < new Date().setHours(0, 0, 0, 0);
  if (isPastDue) return 'OVERDUE';
  if (resolved > 0) return 'IN_PROGRESS';
  return 'SCHEDULED';
}

// ================= Instrument Readiness Dashboard =================
// Snapshot kondisi SAAT INI per equipment — beda dari Health Index (skor komposit
// historis MTTR/MTBF/failure). Jawab pertanyaan "mana yang tidak siap pakai SEKARANG
// dan kenapa", bukan "performanya bagaimana selama N bulan terakhir".

type ReadinessCategory = 'READY' | 'MAINTENANCE_REQUIRED' | 'DEGRADED' | 'DOWN' | 'STANDBY';

interface ReadinessEquipmentInput {
  status: EquipmentStatus;
  conditionStatus: ConditionStatus;
  conditionNote: string | null;
}

interface ReadinessItem {
  equipmentId: string;
  tagNumber: string;
  service: string;
  areaCode: string;
  areaName: string;
  criticality: Criticality;
  status: EquipmentStatus;
  conditionStatus: ConditionStatus;
  category: ReadinessCategory;
  reason: string;
}

// Urutan prioritas SENGAJA fixed (bukan skor tertimbang seperti Health Index) —
// 1 equipment hanya pernah masuk 1 kategori, diambil yang paling parah kalau beberapa
// kondisi terjadi bersamaan (mis. PM overdue SEKALIGUS conditionStatus != GOOD -> DEGRADED,
// bukan MAINTENANCE_REQUIRED, karena compliance PM dianggap lebih mendesak).
function deriveReadinessCategory(
  eq: ReadinessEquipmentInput,
  hasOpenMaintenance: boolean,
  hasOverduePm: boolean,
): ReadinessCategory {
  if (eq.status === 'OUT_OF_SERVICE' || hasOpenMaintenance) return 'DOWN';
  if (hasOverduePm) return 'DEGRADED';
  if (eq.conditionStatus !== 'GOOD') return 'MAINTENANCE_REQUIRED';
  if (eq.status === 'STANDBY') return 'STANDBY';
  return 'READY';
}

function readinessReason(
  category: ReadinessCategory,
  eq: ReadinessEquipmentInput,
  hasOpenMaintenance: boolean,
): string {
  switch (category) {
    case 'DOWN':
      if (eq.status === 'OUT_OF_SERVICE' && hasOpenMaintenance) {
        return 'Out of Service & ada corrective maintenance terbuka';
      }
      return eq.status === 'OUT_OF_SERVICE' ? 'Out of Service' : 'Ada corrective maintenance terbuka';
    case 'DEGRADED':
      return 'PM overdue — periode pemeliharaan terlewat jadwal';
    case 'MAINTENANCE_REQUIRED': {
      const label = eq.conditionStatus === 'OUT_OF_SPECIFICATION' ? 'Out of Specification' : 'Maintenance Required';
      return eq.conditionNote?.trim() ? `${label}: ${eq.conditionNote.trim()}` : label;
    }
    case 'STANDBY':
      return 'Standby — tidak sedang dioperasikan';
    default:
      return '';
  }
}

const READINESS_SEVERITY_RANK: Record<ReadinessCategory, number> = {
  DOWN: 0,
  DEGRADED: 1,
  MAINTENANCE_REQUIRED: 2,
  READY: 3,
  STANDBY: 4,
};

const CRITICALITY_RANK: Record<Criticality, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

interface ReadinessCounts {
  ready: number;
  maintenanceRequired: number;
  degraded: number;
  down: number;
  standby: number;
}

function emptyReadinessCounts(): ReadinessCounts {
  return { ready: 0, maintenanceRequired: 0, degraded: 0, down: 0, standby: 0 };
}

function bumpReadinessCount(counts: ReadinessCounts, category: ReadinessCategory): void {
  if (category === 'READY') counts.ready += 1;
  else if (category === 'MAINTENANCE_REQUIRED') counts.maintenanceRequired += 1;
  else if (category === 'DEGRADED') counts.degraded += 1;
  else if (category === 'DOWN') counts.down += 1;
  else counts.standby += 1;
}

// Standby sengaja DIKELUARKAN dari denominator — equipment idle disengaja bukan
// representasi kegagalan, memasukkannya akan mengecilkan % secara tidak adil.
function readinessPercent(counts: ReadinessCounts): number | null {
  const denom = counts.ready + counts.maintenanceRequired + counts.degraded + counts.down;
  return denom > 0 ? round1((counts.ready / denom) * 100) : null;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// Dipakai khusus getTrend() — key harian (bukan bulanan seperti monthKey di atas).
// Pakai komponen tanggal LOKAL (getFullYear/getMonth/getDate), bukan toISOString(),
// supaya konsisten dengan kolom @db.Date di Postgres (disimpan tanpa timezone, dibaca
// Prisma sebagai Date jam 00:00 — toISOString() bisa geser 1 hari kalau server run
// di timezone dengan offset negatif dari UTC).
function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Daftar semua tanggal dari `from` s.d. `to` (inklusif keduanya), dipakai untuk zero-fill
// supaya hari tanpa data tetap muncul di grafik (titik bernilai 0), bukan "loncat".
function enumerateDayKeys(from: Date, to: Date): string[] {
  const keys: string[] = [];
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const last = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  while (cursor.getTime() <= last.getTime()) {
    keys.push(dayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}

const STATUS_ORDER = ['ACTIVE', 'STANDBY', 'OUT_OF_SERVICE'] as const;
const CRITICALITY_ORDER = ['HIGH', 'MEDIUM', 'LOW'] as const;

function sortByFixedOrder<T extends Record<string, unknown>>(
  rows: T[],
  order: readonly string[],
  key: keyof T,
): T[] {
  return [...rows].sort((a, b) => order.indexOf(String(a[key])) - order.indexOf(String(b[key])));
}

@Injectable()
export class DashboardService {
  constructor(private readonly repository: DashboardRepository) {}

  async getSummary() {
    return this.repository.getSummaryCounts();
  }

  // `from`/`to` opsional — ikut DateRangePicker di Dashboard, hanya memengaruhi chart
  // berbasis KEJADIAN (Maintenance by Area, Failure Category). PM Compliance & Sebaran
  // Equipment SENGAJA tidak ikut: keduanya snapshot kondisi saat ini (status PM yang
  // belum/sedang/sudah dikerjakan, populasi equipment aktif), bukan aktivitas dalam
  // periode — memfilternya pakai tanggal justru akan salah makna (mis. equipment yang
  // dipasang tahun lalu "hilang" dari Sebaran Equipment kalau difilter bulan ini).
  // `source` (Semua/Corrective/Preventive) hanya memengaruhi breakdown Maintenance by
  // Area, konsisten dengan toggle yang sama di TrendChart tab Aktivitas Maintenance.
  async getCharts(from?: Date, to?: Date, source: TrendSource = 'all') {
    const includeCorrective = source !== 'preventive';
    const includePreventive = source !== 'corrective';

    const [
      correctiveByArea,
      pmByArea,
      maintenanceByFailureCategory,
      pmComplianceRaw,
      maintenanceByMonth,
      equipmentByArea,
      equipmentByType,
      equipmentByStatus,
      equipmentByCriticality,
    ] = await Promise.all([
      includeCorrective ? this.repository.getMaintenanceCountByArea(from, to) : Promise.resolve([]),
      includePreventive ? this.repository.getPmExecutionCountByArea(from, to) : Promise.resolve([]),
      this.repository.getMaintenanceCountByFailureCategory(from, to),
      this.repository.getPmComplianceCounts(),
      this.getMaintenanceTrend(),
      this.repository.getEquipmentCountByArea(),
      this.repository.getEquipmentCountByType(),
      this.repository.getEquipmentCountByStatus(),
      this.repository.getEquipmentCountByCriticality(),
    ]);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let overdue = 0;
    let pendingOnTime = 0;
    for (const p of pmComplianceRaw.pendingExecutions) {
      if (p.pmPeriod.plannedDate.getTime() < today.getTime()) overdue++;
      else pendingOnTime++;
    }

    // "Maintenance by Area" = seluruh kegiatan maintenance (Corrective + Preventive)
    // per area — correctiveCount & preventiveCount dipisah (bukan dijumlah jadi 1
    // angka) supaya chart bisa digambar grouped-bar 2 warna per area.
    // Failure Category SENGAJA tetap Corrective-only: PM tidak punya konsep
    // failure category (bukan kejadian kegagalan, tapi jadwal rutin).
    const maintenanceByArea = this.combineByArea(correctiveByArea, pmByArea);

    return {
      maintenanceByMonth,
      maintenanceByArea,
      maintenanceByFailureCategory: maintenanceByFailureCategory.sort((a, b) => b.count - a.count),
      pmCompliance: {
        completed: pmComplianceRaw.completed,
        inProgress: pmComplianceRaw.inProgress,
        pendingOnTime,
        overdue,
      },
      // Sebaran populasi equipment (inventory) — beda dari maintenanceByArea di atas yang
      // menghitung KEJADIAN corrective maintenance, bukan jumlah equipment itu sendiri.
      equipmentByArea: equipmentByArea.sort((a, b) => b.count - a.count),
      equipmentByType: equipmentByType.sort((a, b) => b.count - a.count),
      // Urutan tetap (bukan sort by count) — supaya posisi slice pie chart & legend
      // konsisten antar refresh, tidak tergantung urutan hasil groupBy Postgres.
      equipmentByStatus: sortByFixedOrder(equipmentByStatus, STATUS_ORDER, 'status'),
      equipmentByCriticality: sortByFixedOrder(equipmentByCriticality, CRITICALITY_ORDER, 'criticality'),
    };
  }

  // Gabung 2 daftar {areaCode, areaName, count} (Corrective & Preventive) jadi satu
  // daftar per areaCode dengan correctiveCount/preventiveCount TERPISAH (bukan
  // dijumlah jadi 1 angka) — dipakai di getCharts() utk chart grouped-bar 2 warna.
  // Diurutkan berdasar total (corrective+preventive) terbesar dulu.
  private combineByArea(
    corrective: { areaCode: string; areaName: string; count: number }[],
    preventive: { areaCode: string; areaName: string; count: number }[],
  ) {
    const merged = new Map<string, { areaCode: string; areaName: string; correctiveCount: number; preventiveCount: number }>();
    const getOrInit = (row: { areaCode: string; areaName: string }) => {
      let entry = merged.get(row.areaCode);
      if (!entry) {
        entry = { areaCode: row.areaCode, areaName: row.areaName, correctiveCount: 0, preventiveCount: 0 };
        merged.set(row.areaCode, entry);
      }
      return entry;
    };
    for (const row of corrective) {
      getOrInit(row).correctiveCount += row.count;
    }
    for (const row of preventive) {
      getOrInit(row).preventiveCount += row.count;
    }
    return Array.from(merged.values()).sort((x, y) => y.correctiveCount + y.preventiveCount - (x.correctiveCount + x.preventiveCount));
  }

  // Line terpisah CM vs PM (bukan digabung jadi 1 angka "count" seperti sebelumnya) —
  // supaya pola Corrective (reaktif, biasanya naik-turun tidak terduga) dan Preventive
  // (lebih terjadwal/rutin) kelihatan jelas bedanya di 1 chart yang sama. PM dihitung dari
  // executionDate per equipment (lihat getPmExecutionDatesLastMonths), bukan dari
  // pmPeriod.plannedDate.
  private async getMaintenanceTrend() {
    const since = new Date();
    since.setDate(1);
    since.setHours(0, 0, 0, 0);
    since.setMonth(since.getMonth() - (TREND_MONTHS - 1));

    const [cmRows, pmRows] = await Promise.all([
      this.repository.getMaintenanceDatesLastMonths(since),
      this.repository.getPmExecutionDatesLastMonths(since),
    ]);

    // Zero-fill supaya bulan tanpa data tetap muncul di chart (bukan "loncat").
    const correctiveBuckets = new Map<string, number>();
    const preventiveBuckets = new Map<string, number>();
    for (let i = 0; i < TREND_MONTHS; i++) {
      const key = monthKey(new Date(since.getFullYear(), since.getMonth() + i, 1));
      correctiveBuckets.set(key, 0);
      preventiveBuckets.set(key, 0);
    }
    for (const row of cmRows) {
      const key = monthKey(row.maintenanceDate);
      if (correctiveBuckets.has(key)) {
        correctiveBuckets.set(key, (correctiveBuckets.get(key) ?? 0) + 1);
      }
    }
    for (const row of pmRows) {
      // executionDate dijamin non-null oleh where-clause repository (gte: since pada
      // kolom nullable otomatis mengecualikan NULL), tapi tetap jaga-jaga di sini.
      if (!row.executionDate) continue;
      const key = monthKey(row.executionDate);
      if (preventiveBuckets.has(key)) {
        preventiveBuckets.set(key, (preventiveBuckets.get(key) ?? 0) + 1);
      }
    }

    return Array.from(correctiveBuckets.keys()).map((month) => ({
      month,
      correctiveCount: correctiveBuckets.get(month) ?? 0,
      preventiveCount: preventiveBuckets.get(month) ?? 0,
    }));
  }

  async getKpi(months?: number) {
    const rangeMonths = months && months > 0 ? months : DEFAULT_KPI_MONTHS;
    const since = new Date();
    since.setDate(1);
    since.setHours(0, 0, 0, 0);
    since.setMonth(since.getMonth() - (rangeMonths - 1));

    const [failures, pmExecutions, areaLookup] = await Promise.all([
      this.repository.getFailuresInPeriod(since),
      this.repository.getPmExecutionsInPeriod(since),
      this.repository.getAreaLookup(),
    ]);

    const overallAcc: KpiAccumulator = {
      key: 'overall',
      label: 'Overall',
      downtimeSum: 0,
      downtimeCount: 0,
      failureDates: [],
      pmCompleted: 0,
      pmTotal: 0,
    };
    const byAreaAcc = new Map<string, KpiAccumulator>();
    const byEquipmentAcc = new Map<string, KpiAccumulator>();

    function getOrCreate(map: Map<string, KpiAccumulator>, key: string, label: string, sublabel?: string): KpiAccumulator {
      let acc = map.get(key);
      if (!acc) {
        acc = { key, label, sublabel, downtimeSum: 0, downtimeCount: 0, failureDates: [], pmCompleted: 0, pmTotal: 0 };
        map.set(key, acc);
      }
      return acc;
    }

    for (const f of failures as any[]) {
      const area = areaLookup.get(f.equipment.areaId);
      const areaAcc = getOrCreate(byAreaAcc, f.equipment.areaId, area?.areaCode ?? '-', area?.areaName ?? '-');
      const equipAcc = getOrCreate(byEquipmentAcc, f.equipmentId, f.equipment.tagNumber, f.equipment.service);

      overallAcc.failureDates.push(f.maintenanceDate);
      areaAcc.failureDates.push(f.maintenanceDate);
      equipAcc.failureDates.push(f.maintenanceDate);

      if (f.downtimeHours !== null) {
        const hours = Number(f.downtimeHours);
        overallAcc.downtimeSum += hours;
        overallAcc.downtimeCount += 1;
        areaAcc.downtimeSum += hours;
        areaAcc.downtimeCount += 1;
        equipAcc.downtimeSum += hours;
        equipAcc.downtimeCount += 1;
      }
    }

    for (const p of pmExecutions as any[]) {
      const area = areaLookup.get(p.equipment.areaId);
      const areaAcc = getOrCreate(byAreaAcc, p.equipment.areaId, area?.areaCode ?? '-', area?.areaName ?? '-');
      const equipAcc = getOrCreate(byEquipmentAcc, p.equipmentId, p.equipment.tagNumber, p.equipment.service);

      overallAcc.pmTotal += 1;
      areaAcc.pmTotal += 1;
      equipAcc.pmTotal += 1;
      if (p.status === 'COMPLETED') {
        overallAcc.pmCompleted += 1;
        areaAcc.pmCompleted += 1;
        equipAcc.pmCompleted += 1;
      }
    }

    return {
      period: { months: rangeMonths, from: since.toISOString() },
      overall: finalizeKpi(overallAcc),
      byArea: Array.from(byAreaAcc.values())
        .map((acc) => ({ areaCode: acc.label, areaName: acc.sublabel, ...finalizeKpi(acc) }))
        .sort((a, b) => a.areaCode.localeCompare(b.areaCode)),
      byInstrument: Array.from(byEquipmentAcc.values())
        .map((acc) => ({ tagNumber: acc.label, service: acc.sublabel, ...finalizeKpi(acc) }))
        .sort((a, b) => b.totalFailures - a.totalFailures),
    };
  }

  async getHealthIndex(months?: number) {
    const rangeMonths = months && months > 0 ? months : DEFAULT_KPI_MONTHS;
    const since = new Date();
    since.setDate(1);
    since.setHours(0, 0, 0, 0);
    since.setMonth(since.getMonth() - (rangeMonths - 1));

    const [equipmentList, failures, areaLookup] = await Promise.all([
      this.repository.getActiveEquipmentForHealthIndex(),
      this.repository.getFailuresInPeriod(since),
      this.repository.getAreaLookup(),
    ]);

    // Kumpulkan raw stats per equipment dari riwayat kegagalan dalam periode.
    const statsByEquipment = new Map<string, { downtimeSum: number; downtimeCount: number; dates: Date[] }>();
    for (const f of failures as any[]) {
      let s = statsByEquipment.get(f.equipmentId);
      if (!s) {
        s = { downtimeSum: 0, downtimeCount: 0, dates: [] };
        statsByEquipment.set(f.equipmentId, s);
      }
      s.dates.push(f.maintenanceDate);
      if (f.downtimeHours !== null) {
        s.downtimeSum += Number(f.downtimeHours);
        s.downtimeCount += 1;
      }
    }

    // Baris mentah per equipment — equipment tanpa kegagalan dalam periode
    // tetap dimasukkan (sebagai "Belum Cukup Data"), bukan cuma yang punya riwayat.
    const rows = (equipmentList as any[]).map((eq) => {
      const s = statsByEquipment.get(eq.id);
      const sortedDates = s ? [...s.dates].sort((a, b) => a.getTime() - b.getTime()) : [];
      const area = areaLookup.get(eq.areaId);
      return {
        equipmentId: eq.id as string,
        tagNumber: eq.tagNumber as string,
        service: eq.service as string,
        areaCode: area?.areaCode ?? '-',
        areaName: area?.areaName ?? '-',
        criticality: eq.criticality as 'HIGH' | 'MEDIUM' | 'LOW',
        totalFailures: sortedDates.length,
        mttr: round1(s && s.downtimeCount > 0 ? s.downtimeSum / s.downtimeCount : null),
        mtbf: round1(computeMtbfDays(sortedDates)),
      };
    });

    // "Cukup data" = minimal 1 kejadian gagal tercatat dalam periode (sesuai
    // keputusan desain: equipment tanpa riwayat CM tidak dipaksa masuk skor,
    // supaya idle tidak disalahartikan sebagai reliable).
    const scorable = rows.filter((r) => r.totalFailures > 0);
    const insufficient = rows.filter((r) => r.totalFailures === 0);

    const mttrPeers = scorable.filter((r) => r.mttr !== null).map((r) => r.mttr as number);
    const mtbfPeers = scorable.filter((r) => r.mtbf !== null).map((r) => r.mtbf as number);
    const failurePeers = scorable.map((r) => r.totalFailures);

    const items: HealthIndexItem[] = scorable.map((r) => {
      const parts: { score: number; weight: number }[] = [];
      if (r.mttr !== null) parts.push({ score: percentileScoreAscendingIsBad(mttrPeers, r.mttr), weight: 0.35 });
      if (r.mtbf !== null) parts.push({ score: percentileScoreAscendingIsGood(mtbfPeers, r.mtbf), weight: 0.35 });
      parts.push({ score: percentileScoreAscendingIsBad(failurePeers, r.totalFailures), weight: 0.3 });

      const totalWeight = parts.reduce((sum, p) => sum + p.weight, 0);
      const baseScore = parts.reduce((sum, p) => sum + p.score * p.weight, 0) / totalWeight;

      const deficit = 100 - baseScore;
      const adjusted = 100 - deficit * CRITICALITY_DEFICIT_FACTOR[r.criticality];
      const healthScore = Math.round(Math.max(0, Math.min(100, adjusted)));

      return {
        equipmentId: r.equipmentId,
        tagNumber: r.tagNumber,
        service: r.service,
        areaCode: r.areaCode,
        areaName: r.areaName,
        criticality: r.criticality,
        mttr: r.mttr,
        mtbf: r.mtbf,
        totalFailures: r.totalFailures,
        hasEnoughData: true,
        healthScore,
        category: categorize(healthScore),
      };
    });

    const insufficientItems: HealthIndexItem[] = insufficient.map((r) => ({
      equipmentId: r.equipmentId,
      tagNumber: r.tagNumber,
      service: r.service,
      areaCode: r.areaCode,
      areaName: r.areaName,
      criticality: r.criticality,
      mttr: null,
      mtbf: null,
      totalFailures: 0,
      hasEnoughData: false,
      healthScore: null,
      category: 'INSUFFICIENT_DATA',
    }));

    const allItems = [...items, ...insufficientItems].sort((a, b) => {
      if (a.healthScore === null && b.healthScore === null) return 0;
      if (a.healthScore === null) return 1;
      if (b.healthScore === null) return -1;
      return a.healthScore - b.healthScore; // paling urgent (skor terendah) dulu
    });

    const summary = {
      good: items.filter((i) => i.category === 'GOOD').length,
      fair: items.filter((i) => i.category === 'FAIR').length,
      poor: items.filter((i) => i.category === 'POOR').length,
      critical: items.filter((i) => i.category === 'CRITICAL').length,
      insufficientData: insufficientItems.length,
    };

    return {
      period: { months: rangeMonths, from: since.toISOString() },
      summary,
      items: allItems,
    };
  }

  async getReadiness() {
    const [equipmentList, openMaintenanceIds, overduePmIds, areaLookup, instrumentNameLookup] = await Promise.all([
      this.repository.getEquipmentForReadiness(),
      this.repository.getEquipmentIdsWithOpenMaintenance(),
      this.repository.getEquipmentIdsWithOverduePm(),
      this.repository.getAreaLookup(),
      this.repository.getInstrumentNameLookup(),
    ]);

    const overallCounts = emptyReadinessCounts();
    const byAreaAcc = new Map<string, { areaCode: string; areaName: string; counts: ReadinessCounts }>();
    const byInstrumentTypeAcc = new Map<string, { code: string; name: string; counts: ReadinessCounts }>();

    const items: ReadinessItem[] = (equipmentList as any[]).map((eq) => {
      const hasOpenMaintenance = openMaintenanceIds.has(eq.id);
      const hasOverduePm = overduePmIds.has(eq.id);
      const category = deriveReadinessCategory(eq, hasOpenMaintenance, hasOverduePm);
      const area = areaLookup.get(eq.areaId);
      const areaCode = area?.areaCode ?? '-';
      const areaName = area?.areaName ?? '-';
      const instrumentName = instrumentNameLookup.get(eq.instrumentNameId);
      const instrumentTypeCode = instrumentName?.code ?? '-';
      const instrumentTypeName = instrumentName?.name ?? '-';

      bumpReadinessCount(overallCounts, category);

      let areaAcc = byAreaAcc.get(eq.areaId);
      if (!areaAcc) {
        areaAcc = { areaCode, areaName, counts: emptyReadinessCounts() };
        byAreaAcc.set(eq.areaId, areaAcc);
      }
      bumpReadinessCount(areaAcc.counts, category);

      let instrumentTypeAcc = byInstrumentTypeAcc.get(eq.instrumentNameId);
      if (!instrumentTypeAcc) {
        instrumentTypeAcc = { code: instrumentTypeCode, name: instrumentTypeName, counts: emptyReadinessCounts() };
        byInstrumentTypeAcc.set(eq.instrumentNameId, instrumentTypeAcc);
      }
      bumpReadinessCount(instrumentTypeAcc.counts, category);

      return {
        equipmentId: eq.id as string,
        tagNumber: eq.tagNumber as string,
        service: eq.service as string,
        areaCode,
        areaName,
        criticality: eq.criticality as Criticality,
        status: eq.status as EquipmentStatus,
        conditionStatus: eq.conditionStatus as ConditionStatus,
        category,
        reason: readinessReason(category, eq, hasOpenMaintenance),
      };
    });

    const nonReadyItems = items
      .filter((i) => i.category !== 'READY' && i.category !== 'STANDBY')
      .sort((a, b) => {
        const severityDiff = READINESS_SEVERITY_RANK[a.category] - READINESS_SEVERITY_RANK[b.category];
        if (severityDiff !== 0) return severityDiff;
        return CRITICALITY_RANK[a.criticality] - CRITICALITY_RANK[b.criticality];
      });

    // Worst-readiness-first: null (tidak ada equipment non-standby) ditaruh paling akhir.
    const byReadinessPercentAsc = (a: { readinessPercent: number | null }, b: { readinessPercent: number | null }) => {
      if (a.readinessPercent === null && b.readinessPercent === null) return 0;
      if (a.readinessPercent === null) return 1;
      if (b.readinessPercent === null) return -1;
      return a.readinessPercent - b.readinessPercent;
    };

    return {
      summary: {
        totalEquipment: items.length,
        readinessPercent: readinessPercent(overallCounts),
        ...overallCounts,
      },
      byArea: Array.from(byAreaAcc.values())
        .map((acc) => ({
          areaCode: acc.areaCode,
          areaName: acc.areaName,
          readinessPercent: readinessPercent(acc.counts),
          ...acc.counts,
        }))
        .sort(byReadinessPercentAsc),
      byInstrumentType: Array.from(byInstrumentTypeAcc.values())
        .map((acc) => ({
          code: acc.code,
          name: acc.name,
          readinessPercent: readinessPercent(acc.counts),
          ...acc.counts,
        }))
        .sort(byReadinessPercentAsc),
      items: nonReadyItems,
    };
  }

  // Time series harian untuk 1 metric — dipakai saat kotak summary clickable di tab
  // Dashboard diklik (ganti metric yang digambar di "Grafik Performa"). `to` diperlakukan
  // inklusif oleh controller (sudah dimajukan ke akhir hari, lihat DashboardController.getTrend).
  async getTrend(metric: TrendMetric, from: Date, to: Date, source: TrendSource = 'all') {
    const dayKeys = enumerateDayKeys(from, to);
    const buckets = new Map<string, number>(dayKeys.map((k) => [k, 0]));
    const bump = (date: Date, amount = 1) => {
      const key = dayKey(date);
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + amount);
    };

    // `source` cuma relevan utk metric maintenance_* (toggle Semua/Corrective/Preventive
    // di tab "Aktivitas Maintenance") — includeCorrective/includePreventive dipakai di
    // ke-4 case di bawah utk skip query yang tidak diminta.
    const includeCorrective = source !== 'preventive';
    const includePreventive = source !== 'corrective';

    switch (metric) {
      // "Total/Open/In Progress/Completed" = Corrective + Preventive digabung (keduanya
      // sama-sama "kegiatan maintenance"), kecuali source memfilter ke salah satunya saja.
      case 'maintenance_total': {
        const [cmRows, pmRows] = await Promise.all([
          includeCorrective ? this.repository.getMaintenanceDatesInRange(from, to) : Promise.resolve([]),
          includePreventive ? this.repository.getPmExecutionDatesInRange(from, to) : Promise.resolve([]),
        ]);
        cmRows.forEach((r) => bump(r.maintenanceDate));
        // executionDate (tanggal aktual dikerjakan) kalau sudah ada, plannedDate cuma
        // fallback untuk eksekusi yang belum dikerjakan (lihat catatan di repository).
        pmRows.forEach((r: any) => bump(r.executionDate ?? r.pmPeriod.plannedDate));
        break;
      }

      case 'maintenance_open': {
        // PENDING = PM yang belum dieksekusi, dianggap padanan "Open" utk Corrective.
        const [cmRows, pmRows] = await Promise.all([
          includeCorrective ? this.repository.getMaintenanceDatesInRange(from, to, 'OPEN') : Promise.resolve([]),
          includePreventive ? this.repository.getPmExecutionDatesInRange(from, to, 'PENDING') : Promise.resolve([]),
        ]);
        cmRows.forEach((r) => bump(r.maintenanceDate));
        // executionDate (tanggal aktual dikerjakan) kalau sudah ada, plannedDate cuma
        // fallback untuk eksekusi yang belum dikerjakan (lihat catatan di repository).
        pmRows.forEach((r: any) => bump(r.executionDate ?? r.pmPeriod.plannedDate));
        break;
      }

      case 'maintenance_in_progress': {
        // Sebelum 29 Nov 2026 metric ini CM-only — PmPeriodExecution waktu itu cuma punya
        // PENDING/COMPLETED, tidak ada state "sedang dikerjakan" di level eksekusi PM.
        // Sejak PmExecutionStatus.IN_PROGRESS ditambahkan (Fase 1), PM ikut digabung di
        // sini juga, konsisten dengan maintenance_total/open/completed di atas & di bawah.
        const [cmRows, pmRows] = await Promise.all([
          includeCorrective ? this.repository.getMaintenanceDatesInRange(from, to, 'IN_PROGRESS') : Promise.resolve([]),
          includePreventive ? this.repository.getPmExecutionDatesInRange(from, to, 'IN_PROGRESS') : Promise.resolve([]),
        ]);
        cmRows.forEach((r) => bump(r.maintenanceDate));
        // executionDate (tanggal aktual dikerjakan) kalau sudah ada, plannedDate cuma
        // fallback untuk eksekusi yang belum dikerjakan (lihat catatan di repository).
        pmRows.forEach((r: any) => bump(r.executionDate ?? r.pmPeriod.plannedDate));
        break;
      }

      case 'maintenance_completed': {
        const [cmRows, pmRows] = await Promise.all([
          includeCorrective ? this.repository.getMaintenanceDatesInRange(from, to, 'COMPLETED') : Promise.resolve([]),
          includePreventive ? this.repository.getPmExecutionDatesInRange(from, to, 'COMPLETED') : Promise.resolve([]),
        ]);
        cmRows.forEach((r) => bump(r.maintenanceDate));
        // executionDate (tanggal aktual dikerjakan) kalau sudah ada, plannedDate cuma
        // fallback untuk eksekusi yang belum dikerjakan (lihat catatan di repository).
        pmRows.forEach((r: any) => bump(r.executionDate ?? r.pmPeriod.plannedDate));
        break;
      }

      case 'equipment_total':
      case 'equipment_active':
      case 'equipment_standby':
      case 'equipment_out_of_service': {
        const statusByMetric = {
          equipment_total: undefined,
          equipment_active: 'ACTIVE' as const,
          equipment_standby: 'STANDBY' as const,
          equipment_out_of_service: 'OUT_OF_SERVICE' as const,
        };
        const rows = await this.repository.getEquipmentCreatedDatesInRange(from, to, statusByMetric[metric]);
        rows.forEach((r) => bump(r.createdAt));
        break;
      }

      case 'kpi_failures': {
        const rows = await this.repository.getCompletedMaintenanceDatesInRange(from, to);
        rows.forEach((r) => bump(r.maintenanceDate));
        break;
      }

      case 'kpi_downtime_hours': {
        const rows = await this.repository.getCompletedMaintenanceDatesInRange(from, to);
        rows.forEach((r) => bump(r.maintenanceDate, r.downtimeHours !== null ? Number(r.downtimeHours) : 0));
        break;
      }

      case 'kpi_pm_completed':
      case 'kpi_pm_pending': {
        const status = metric === 'kpi_pm_completed' ? 'COMPLETED' : 'PENDING';
        const rows = await this.repository.getPmExecutionDatesInRange(from, to, status);
        rows.forEach((r: any) => bump(r.executionDate ?? r.pmPeriod.plannedDate));
        break;
      }

      case 'wo_total':
      case 'wo_created':
      case 'wo_released':
      case 'wo_technically_completed':
      case 'wo_closed': {
        const stageByMetric = {
          wo_total: undefined,
          wo_created: 'CREATED' as const,
          wo_released: 'RELEASED' as const,
          wo_technically_completed: 'TECHNICALLY_COMPLETED' as const,
          wo_closed: 'CLOSED' as const,
        };
        const rows = await this.repository.getWorkOrderDatesInRange(from, to, { stage: stageByMetric[metric] });
        rows.forEach((r) => r.basicStartDate && bump(r.basicStartDate));
        break;
      }

      case 'wo_unmatched': {
        const rows = await this.repository.getWorkOrderDatesInRange(from, to, { unmatchedOnly: true });
        rows.forEach((r) => r.basicStartDate && bump(r.basicStartDate));
        break;
      }
    }

    return dayKeys.map((date) => ({ date, value: round1(buckets.get(date) ?? 0) ?? 0 }));
  }

  async getRecent() {
    const [latestRows, upcomingRows] = await Promise.all([
      this.repository.getLatestMaintenance(LATEST_MAINTENANCE_TAKE),
      this.repository.getUpcomingPmPeriods(UPCOMING_PM_TAKE),
    ]);

    const latestMaintenance = latestRows.map((row: any) => ({
      id: row.id,
      maintenanceDate: row.maintenanceDate,
      // equipment bisa NULL (baris "Perlu Review" hasil Import ESPK) — ?? null supaya
      // konsisten dengan tipe LatestMaintenanceItem.equipment (sebelumnya diasumsikan
      // selalu ada, berpotensi crash di frontend kalau baris needsReview masuk 10 terbaru).
      equipment: row.equipment ?? null,
      importedTagNumberRaw: row.importedTagNumberRaw ?? null,
      areaCode: row.area?.areaCode ?? '—',
      failureCategory: row.failureCategory,
      status: row.status,
    }));

    const upcomingPmPeriods = upcomingRows.map((period: any) => {
      const total = period.executions.length;
      const completed = period.executions.filter((e: any) => e.status === 'COMPLETED').length;
      const cancelled = period.executions.filter((e: any) => e.status === 'CANCELLED').length;
      return {
        id: period.id,
        periodNumber: period.periodNumber,
        plannedDate: period.plannedDate,
        programId: period.pmProgram.id,
        programName: period.pmProgram.name,
        vendorName: period.pmProgram.vendor.name,
        totalEquipment: total,
        completedEquipment: completed,
        cancelledEquipment: cancelled,
        status: derivePeriodStatus(period.plannedDate, total, completed + cancelled),
      };
    });

    return { latestMaintenance, upcomingPmPeriods };
  }
}

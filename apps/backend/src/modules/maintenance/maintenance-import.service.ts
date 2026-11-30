import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { Criticality, FailureCategory, FailureMode, ImportMode, ImportRowSeverity, MaintenanceStatus } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ImportBatchRepository, NewImportRow } from '../equipment/import-batch.repository';
import { EquipmentService } from '../equipment/equipment.service';
import { UsersService } from '../users/users.service';
import { MaintenanceRepository } from './maintenance.repository';
import { parseEspkWorkbookAsync, ParsedEspkRow } from './maintenance-espk-import.util';
import { EspkImportPreviewResultDto } from './dto/espk-import-preview-result.dto';
import { EspkImportCommitResultDto } from './dto/espk-import-commit-result.dto';
import { EspkImportBatchRowDto } from './dto/espk-import-batch-row.dto';
import { EspkLastImportInfoDto } from './dto/espk-last-import-info.dto';
import { UpdateEspkImportRowDto } from './dto/update-espk-import-row.dto';
import { QueryImportRowsDto } from './dto/query-import-rows.dto';
import { buildPaginationMeta, PaginatedResult } from '../../common/dto/pagination-query.dto';

// Ekspor ESPK mingguan realistanya puluhan baris (lihat analisis "Draft SPK" 30 Nov 2026,
// 72 baris sumber) — 500 sudah jauh di atas itu, tidak perlu sebesar limit Work Order SAP (1000).
const MAX_ROWS = 500;
const BATCH_EXPIRY_HOURS = 24;

/**
 * Field "soft" — kalau kosong, baris TETAP di-commit (tidak diblok) tapi ditandai
 * needsReview = true, supaya dilengkapi/dihubungkan belakangan lewat edit biasa
 * (lihat MaintenanceService.update(), pola yang sama dengan "Antrian Belum Terhubung"
 * di modul Work Order). Field di luar daftar ini (maintenanceDate, problemDescription)
 * tetap "hard" — kosong = ERROR, baris diblok total dari commit.
 */
const REVIEWABLE_FIELDS = ['equipmentId', 'technicianId', 'failureCategory'] as const;

/**
 * Bentuk payload yang disimpan di ImportBatchRow.payload (JSON) untuk satu baris Import ESPK.
 * raw* = apa adanya dari file sumber (ditampilkan read-only di layar review); yang lain hasil
 * resolve (equipmentId dkk) yang BISA diedit lewat PATCH import/:batchId/rows/:rowNumber.
 */
export interface EspkRowPayload {
  sourceRowNumber: number;
  subIndex: number;
  subTotal: number;
  spkNumber: string;
  area: string;
  unit: string;
  tagNumberRaw: string;
  priorityEspk: string;
  priority: Criticality;
  statusEspk: string;
  status: MaintenanceStatus;
  problemDescription: string | null;
  actionTaken: string | null;
  maintenanceDate: string | null; // ISO date (YYYY-MM-DD)
  completionDate: string | null; // ISO date
  reportedBy: string | null;
  sikaNumber: string | null;
  isDuplicate: boolean;
  equipmentId: string | null;
  equipmentTagMatched: string | null;
  technicianId: string | null;
  technicianNameMatched: string | null;
  failureCategory: FailureCategory | null;
  failureMode: FailureMode | null;
  missingFields: string[];
}

function toIsoDate(date: Date | undefined): string | null {
  if (!date || isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class MaintenanceImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly importBatchRepository: ImportBatchRepository,
    private readonly maintenanceRepository: MaintenanceRepository,
    private readonly equipmentService: EquipmentService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Hitung ulang missingFields/severity/messages untuk satu baris dari payload-nya saat ini —
   * dipakai saat preview (pertama kali) MAUPUN setelah PATCH (re-validate field yang baru
   * diisi). Baris isDuplicate SELALU OK (tidak pernah dicek field lain — toh tidak akan
   * di-insert, lihat commitBatch()).
   *
   * Dua kelas field kosong (keputusan 30 Nov 2026):
   * - "Hard" (maintenanceDate, problemDescription): kosong = ERROR, baris diblok total dari
   *   commit (data sumbernya memang tidak terbaca/tidak ada di file ESPK).
   * - "Reviewable" (REVIEWABLE_FIELDS — equipmentId/technicianId/failureCategory): kosong =
   *   WARNING, baris TETAP bisa di-commit dengan field itu NULL + needsReview = true di
   *   commitBatch(), dilengkapi belakangan lewat edit biasa.
   */
  private computeSeverity(payload: EspkRowPayload): { severity: ImportRowSeverity; messages: string[] } {
    if (payload.isDuplicate) {
      return { severity: 'OK', messages: ['Nomor ESPK ini sudah ada di sistem — baris akan DILEWATI saat commit (tidak ditulis ulang)'] };
    }

    const missingHard: string[] = [];
    const missingReviewable: string[] = [];
    const messages: string[] = [];
    if (!payload.maintenanceDate) {
      missingHard.push('maintenanceDate');
      messages.push('Kolom "Issued Date" kosong/tidak terbaca di file sumber — baris tidak bisa diimport');
    }
    if (!payload.problemDescription) {
      missingHard.push('problemDescription');
      messages.push('Kolom "Malfunction Report" kosong di file sumber — baris tidak bisa diimport');
    }
    if (!payload.equipmentId) {
      missingReviewable.push('equipmentId');
      messages.push(
        `Tag Number "${payload.tagNumberRaw || '(kosong)'}" tidak ditemukan di master Instrument — bisa dipilih sekarang, atau tetap di-commit dan dilengkapi/dihubungkan belakangan (ditandai Perlu Review)`,
      );
    }
    if (!payload.technicianId) {
      missingReviewable.push('technicianId');
      messages.push('Teknisi belum dipilih — bisa dipilih sekarang, atau tetap di-commit dan dilengkapi belakangan (ditandai Perlu Review)');
    }
    if (!payload.failureCategory) {
      missingReviewable.push('failureCategory');
      messages.push('Failure Category belum dipilih — bisa dipilih sekarang, atau tetap di-commit dan dilengkapi belakangan (ditandai Perlu Review)');
    }

    payload.missingFields = [...missingHard, ...missingReviewable];
    const severity: ImportRowSeverity = missingHard.length > 0 ? 'ERROR' : missingReviewable.length > 0 ? 'WARNING' : 'OK';
    return { severity, messages };
  }

  private buildInitialPayload(row: ParsedEspkRow, tagMap: Map<string, { id: string; tagNumber: string }>, isDuplicate: boolean): EspkRowPayload {
    const tag = tagMap.get(row.tagNumberRaw.toUpperCase());
    // "Finished At" (status FINISHED) atau "Closed At" (status CLOSED) — pakai yang terisi;
    // keduanya sama-sama jadi completionDate (sistem tidak bedakan FINISHED vs CLOSED).
    const completion = row.status === 'COMPLETED' ? (row.finishedAt ?? row.closedAt) : undefined;

    return {
      sourceRowNumber: row.sourceRowNumber,
      subIndex: row.subIndex,
      subTotal: row.subTotal,
      spkNumber: row.spkNumber,
      area: row.area,
      unit: row.unit,
      tagNumberRaw: row.tagNumberRaw,
      priorityEspk: row.priorityEspk,
      priority: row.priority,
      statusEspk: row.statusEspk,
      status: row.status,
      problemDescription: row.problemDescription ?? null,
      actionTaken: row.actionTaken ?? null,
      maintenanceDate: toIsoDate(row.issuedAt),
      completionDate: toIsoDate(completion),
      reportedBy: row.reportedBy ?? null,
      sikaNumber: row.sikaNumber ?? null,
      isDuplicate,
      equipmentId: tag?.id ?? null,
      equipmentTagMatched: tag?.tagNumber ?? null,
      technicianId: null,
      technicianNameMatched: null,
      failureCategory: null,
      failureMode: null,
      missingFields: [],
    };
  }

  async previewUpload(buffer: Buffer, filename: string, userId: string): Promise<EspkImportPreviewResultDto> {
    const parsedRows = await parseEspkWorkbookAsync(buffer);
    if (parsedRows.length > MAX_ROWS) {
      throw new BadRequestException(`File berisi ${parsedRows.length} baris (setelah multi-tag dipecah), melebihi batas ${MAX_ROWS} baris per upload`);
    }

    const tagMap = await this.equipmentService.findAllActiveEquipmentByTagUpper();
    const candidateSpkNumbers = parsedRows.map((r) => r.spkNumber).filter((s): s is string => Boolean(s));
    const existingSpk = await this.maintenanceRepository.findExistingSpkNumbers(candidateSpkNumbers);

    const newRows: NewImportRow[] = parsedRows.map((row, idx) => {
      const isDuplicate = row.spkNumber ? existingSpk.has(row.spkNumber) : false;
      const payload = this.buildInitialPayload(row, tagMap, isDuplicate);
      const { severity, messages } = this.computeSeverity(payload);
      return {
        rowNumber: idx + 1,
        payload: payload as unknown as Prisma.InputJsonValue,
        severity,
        messages,
        action: isDuplicate ? 'NO_CHANGE' : 'CREATE',
        targetEquipmentId: payload.equipmentId ?? undefined,
      };
    });

    const checksum = createHash('sha256').update(buffer).digest('hex');
    const expiresAt = new Date(Date.now() + BATCH_EXPIRY_HOURS * 60 * 60 * 1000);

    const batch = await this.importBatchRepository.createBatchWithRows({
      entityType: 'CORRECTIVE_MAINTENANCE',
      // String literal, BUKAN ImportMode.CREATE_ONLY — enum Prisma hanya aman dipakai sebagai TYPE
      // di sini (lihat import type di atas), karena objek runtime-nya tidak selalu ter-generate di
      // semua environment (mis. sandbox tanpa akses binari Prisma). Nilai string sama persis.
      mode: 'CREATE_ONLY',
      filename,
      fileChecksum: checksum,
      createdById: userId,
      expiresAt,
      rows: newRows,
    });

    return this.toPreviewResult(batch);
  }

  private async toPreviewResult(batch: {
    id: string;
    filename: string;
    totalRows: number;
    okRows: number;
    warningRows: number;
    errorRows: number;
    expiresAt: Date;
  }): Promise<EspkImportPreviewResultDto> {
    const { noChangeRows } = await this.importBatchRepository.countActionsForCommittableRows(batch.id);
    return {
      batchId: batch.id,
      filename: batch.filename,
      totalRows: batch.totalRows,
      okRows: batch.okRows,
      warningRows: batch.warningRows,
      errorRows: batch.errorRows,
      skippedRows: noChangeRows,
      expiresAt: batch.expiresAt,
      canCommit: batch.errorRows === 0,
    };
  }

  private async assertBatch(batchId: string) {
    const batch = await this.importBatchRepository.findBatchById(batchId);
    if (!batch || batch.entityType !== 'CORRECTIVE_MAINTENANCE') {
      throw new NotFoundException('Batch Import ESPK tidak ditemukan');
    }
    return batch;
  }

  async getBatch(batchId: string): Promise<EspkImportPreviewResultDto> {
    const batch = await this.assertBatch(batchId);
    return this.toPreviewResult(batch);
  }

  /**
   * Info "Data terakhir diupdate ..." + rentang tanggal di atas list Corrective Maintenance —
   * null kalau belum pernah ada Import ESPK yang commit. insertedCount & rentang tanggal dihitung
   * dari record CorrectiveMaintenance yang benar-benar ber-importBatchId ini (lihat catatan di
   * MaintenanceRepository.getImportedDateRange — BUKAN dari batch.okRows, yang ikut menghitung
   * baris duplikat/dilewati).
   */
  async getLastImportInfo(): Promise<EspkLastImportInfoDto> {
    const batch = await this.importBatchRepository.findLatestCommitted('CORRECTIVE_MAINTENANCE');
    if (!batch) {
      return { committedAt: null, filename: null, insertedCount: null, dateFrom: null, dateTo: null };
    }
    const range = await this.maintenanceRepository.getImportedDateRange(batch.id);
    return {
      committedAt: batch.committedAt,
      filename: batch.filename,
      insertedCount: range.count,
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
    };
  }

  async listRows(batchId: string, query: QueryImportRowsDto): Promise<PaginatedResult<EspkImportBatchRowDto>> {
    await this.assertBatch(batchId);
    const { rows, total } = await this.importBatchRepository.findRows(batchId, { severity: query.severity, skip: query.skip, take: query.limit });
    const data = rows.map(
      (r: { rowNumber: number; severity: ImportRowSeverity; messages: unknown; payload: unknown }): EspkImportBatchRowDto => ({
        rowNumber: r.rowNumber,
        severity: r.severity,
        messages: r.messages as string[],
        raw: r.payload as Record<string, unknown>,
      }),
    );
    return { data, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  /**
   * Lengkapi 1 baris yang masih ERROR (pilih equipmentId/technicianId/failureCategory manual
   * di layar review) — satu-satunya cara baris Import ESPK bisa pindah dari ERROR ke OK, karena
   * field-field ini TIDAK BISA di-auto-fill dari file sumber (lihat diskusi desain 30 Nov 2026).
   */
  async updateRow(batchId: string, rowNumber: number, dto: UpdateEspkImportRowDto): Promise<EspkImportBatchRowDto> {
    const batch = await this.assertBatch(batchId);
    if (batch.status !== 'VALIDATED') {
      throw new ConflictException(`Batch berstatus ${batch.status} — hanya baris di batch VALIDATED yang bisa diedit`);
    }
    if (batch.expiresAt < new Date()) {
      throw new ConflictException('Batch sudah kedaluwarsa — lakukan preview ulang');
    }

    const row = await this.importBatchRepository.findRow(batchId, rowNumber);
    if (!row) {
      throw new NotFoundException(`Baris nomor ${rowNumber} tidak ditemukan di batch ini`);
    }
    const payload = row.payload as unknown as EspkRowPayload;
    if (payload.isDuplicate) {
      throw new BadRequestException('Baris ini sudah otomatis dilewati (nomor ESPK sudah ada) — tidak perlu/tidak bisa diedit');
    }

    if (dto.equipmentId) {
      const equipment = await this.equipmentService.findOne(dto.equipmentId).catch(() => {
        throw new BadRequestException(`Equipment dengan id '${dto.equipmentId}' tidak ditemukan`);
      });
      payload.equipmentId = equipment.id;
      payload.equipmentTagMatched = equipment.tagNumber;
    }
    if (dto.technicianId) {
      const technician = await this.usersService.findOne(dto.technicianId).catch(() => {
        throw new BadRequestException(`Technician dengan id '${dto.technicianId}' tidak ditemukan atau tidak aktif`);
      });
      payload.technicianId = technician.id;
      payload.technicianNameMatched = technician.fullName;
    }
    if (dto.failureCategory) {
      payload.failureCategory = dto.failureCategory;
    }
    if (dto.failureMode) {
      payload.failureMode = dto.failureMode;
    }

    const { severity, messages } = this.computeSeverity(payload);
    const { row: updatedRow } = await this.importBatchRepository.updateRowAndRecount(batchId, rowNumber, {
      payload: payload as unknown as Prisma.InputJsonValue,
      severity,
      messages,
    });

    return {
      rowNumber: updatedRow.rowNumber,
      severity: updatedRow.severity,
      messages: updatedRow.messages as string[],
      raw: updatedRow.payload as Record<string, unknown>,
    };
  }

  async commitBatch(batchId: string, userId: string): Promise<EspkImportCommitResultDto> {
    const batch = await this.assertBatch(batchId);
    if (batch.status === 'COMMITTED') {
      throw new ConflictException('Batch ini sudah pernah di-commit sebelumnya');
    }
    if (batch.status === 'EXPIRED' || batch.expiresAt < new Date()) {
      throw new ConflictException('Batch sudah kedaluwarsa — lakukan preview ulang');
    }
    if (batch.errorRows > 0) {
      throw new BadRequestException('Masih ada baris ERROR — lengkapi dulu lewat PATCH import/:batchId/rows/:rowNumber sebelum commit');
    }

    const rows = await this.importBatchRepository.findCommittableRows(batchId);
    const toInsert = (rows as { payload: unknown }[])
      .map((r) => r.payload as unknown as EspkRowPayload)
      .filter((p) => !p.isDuplicate);
    const skippedCount = rows.length - toInsert.length;

    // REVIEWABLE_FIELDS kosong (equipmentId/technicianId/failureCategory) TIDAK lagi memblok
    // commit (lihat computeSeverity) — baris tetap di-insert dengan field itu NULL + needsReview
    // = true, dilengkapi belakangan lewat edit biasa (PATCH /maintenance/:id).
    const insertData = toInsert.map((p) => ({
      spkNumber: p.spkNumber,
      maintenanceDate: new Date(p.maintenanceDate as string),
      equipmentId: p.equipmentId ?? undefined,
      // Fallback tampilan "Tag Number" selama baris ini belum dihubungkan — lihat catatan
      // di schema.prisma. Hanya diisi kalau equipmentId gagal di-resolve; kalau equipmentId
      // ADA, Tag Number sudah bisa diambil dari relasi equipment, tidak perlu disimpan dobel.
      importedTagNumberRaw: p.equipmentId ? undefined : p.tagNumberRaw,
      areaId: undefined as string | undefined, // di-resolve di bawah kalau equipmentId ada
      failureCategory: p.failureCategory ?? undefined,
      problemDescription: p.problemDescription as string,
      actionTaken: p.actionTaken ?? undefined,
      technicianId: p.technicianId ?? undefined,
      priority: p.priority,
      status: p.status,
      completionDate: p.completionDate ? new Date(p.completionDate) : undefined,
      createdById: userId,
      importBatchId: batchId,
      needsReview: !p.equipmentId || !p.technicianId || !p.failureCategory,
    }));

    // areaId didenormalisasi dari equipment (bukan dari teks "Area" ESPK) — konsisten dengan
    // create() biasa lewat form (lihat MaintenanceService.resolveAreaId). 1 query ambil semua
    // equipment yang relevan sekaligus, bukan N query per baris. Baris TANPA equipmentId
    // (needsReview) dilewati di sini — areaId-nya tetap NULL sampai equipment dihubungkan.
    const equipmentIds = [...new Set(insertData.map((d) => d.equipmentId).filter((id): id is string => Boolean(id)))];
    const equipments: { id: string; areaId: string }[] = equipmentIds.length
      ? await this.prisma.equipment.findMany({ where: { id: { in: equipmentIds } }, select: { id: true, areaId: true } })
      : [];
    const areaByEquipmentId = new Map(equipments.map((e: { id: string; areaId: string }) => [e.id, e.areaId]));
    for (const d of insertData) {
      if (!d.equipmentId) continue;
      const areaId = areaByEquipmentId.get(d.equipmentId);
      if (!areaId) {
        throw new BadRequestException(`Equipment '${d.equipmentId}' pada baris dengan ESPK '${d.spkNumber}' tidak ditemukan lagi — preview ulang`);
      }
      d.areaId = areaId;
    }

    try {
      await this.prisma.$transaction(async (tx: any) => {
        if (insertData.length > 0) {
          await tx.correctiveMaintenance.createMany({ data: insertData });
        }
        await tx.importBatch.update({ where: { id: batchId }, data: { status: 'COMMITTED', committedAt: new Date() } });
      });
    } catch (err) {
      await this.importBatchRepository.updateStatus(batchId, 'FAILED');
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Salah satu nomor ESPK sudah dipakai record lain (race condition) — preview ulang untuk memastikan data terkini');
      }
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2028') {
        throw new ServiceUnavailableException('Commit timeout — coba lagi dalam beberapa saat');
      }
      throw err;
    }

    return {
      batchId,
      status: 'COMMITTED',
      insertedCount: insertData.length,
      skippedCount,
      committedAt: new Date(),
    };
  }
}

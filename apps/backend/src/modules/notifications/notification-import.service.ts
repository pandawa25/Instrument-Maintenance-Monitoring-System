import { randomUUID, createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { ImportMode, ImportRowSeverity, Prisma } from '@prisma/client';
import { normalizeErpEquipmentTag } from '@imms/shared-utils';
import { PrismaService } from '../../prisma/prisma.service';
import { ImportBatchRepository, NewImportRow } from '../equipment/import-batch.repository';
import { EquipmentService } from '../equipment/equipment.service';
import { SAP_NOTIFICATION_COLUMN_HEADERS, deriveNotificationLifecycleStage } from './notification-matching.util';
import {
  NOTIFICATION_FULL_UPSERT_SQL,
  NotificationFullUpsertInput,
  buildNotificationFullUpsertParams,
} from './notification-bulk-sql';
import { NotifImportPreviewResultDto } from './dto/notif-import-preview-result.dto';
import { NotifImportCommitResultDto } from './dto/notif-import-commit-result.dto';
import { NotifLastImportInfoDto } from './dto/notif-last-import-info.dto';
import { NotifImportBatchRowDto } from './dto/notif-import-batch-row.dto';
import { QueryImportRowsDto } from '../work-orders/dto/query-import-rows.dto';
import { buildPaginationMeta, PaginatedResult } from '../../common/dto/pagination-query.dto';

// Batas sama dengan Bulk Upload Equipment & Import Work Order — file lebih besar harus dipecah user.
const MAX_ROWS = 1000;
const BATCH_EXPIRY_HOURS = 24;
// Commit memakai 1 batch SQL (Notification saja — beda dari Work Order import yang 2 batch SQL),
// di-chunk 500 baris per statement lewat `INSERT ... FROM jsonb_to_recordset($1) ... ON CONFLICT
// DO UPDATE` (lihat notification-bulk-sql.ts) — pola sama WorkOrderImportService.
const COMMIT_TX_OPTIONS = { timeout: 120_000, maxWait: 10_000 };

interface ParsedNotifRow {
  notificationNo?: string;
  notifType?: string;
  notifDate?: Date;
  orderNo?: string;
  description?: string;
  functionalLocation?: string;
  equipmentRaw?: string;
  plant?: string;
  userStatus?: string;
  systemStatus?: string;
  reportedBy?: string;
  priority?: string;
  createdOn?: Date;
}

function cellText(value: ExcelJS.CellValue): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'object') {
    const obj = value as any;
    // Rich text / hyperlink cell shapes — kolom teks biasa di export SAP PM ini seharusnya
    // plain string, tapi dijaga untuk kasus file yang sempat dibuka/disimpan ulang di Excel.
    if (Array.isArray(obj.richText)) return obj.richText.map((p: { text: string }) => p.text).join('').trim() || undefined;
    if (typeof obj.text === 'string') return obj.text.trim() || undefined;
    if (obj.result !== undefined) return cellText(obj.result);
  }
  const str = String(value).trim();
  return str || undefined;
}

function cellDate(value: ExcelJS.CellValue): Date | undefined {
  if (value instanceof Date) return value;
  const text = cellText(value);
  if (!text) return undefined;
  const parsed = new Date(text);
  return isNaN(parsed.getTime()) ? undefined : parsed;
}

@Injectable()
export class NotificationImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly importBatchRepository: ImportBatchRepository,
    private readonly equipmentService: EquipmentService,
  ) {}

  private async parseWorkbook(buffer: Buffer): Promise<ParsedNotifRow[]> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as never);
    } catch {
      throw new BadRequestException('File tidak bisa dibaca — pastikan formatnya .xlsx');
    }
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new BadRequestException('File Excel tidak punya sheet apa pun');
    }

    const headerRow = sheet.getRow(1);
    const colIndex = new Map<string, number>();
    // "Priority" muncul 2x di export SAP PM Notification asli — ambil KEMUNCULAN PERTAMA,
    // pola sama persis dgn penanganan "Description" ganda di WO import.
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const text = cellText(cell.value);
      if (text && !colIndex.has(text)) colIndex.set(text, colNumber);
    });

    const required = [SAP_NOTIFICATION_COLUMN_HEADERS.notification, SAP_NOTIFICATION_COLUMN_HEADERS.description];
    const missing = required.filter((h) => !colIndex.has(h));
    if (missing.length > 0) {
      throw new BadRequestException(
        `Format file tidak dikenali — kolom ${missing.map((m) => `"${m}"`).join(', ')} tidak ditemukan di baris header. ` +
          'Pastikan file adalah export Notification SAP PM asli (mis. "Notif 01012026.xlsx"), bukan export Work Order ' +
          '(keduanya export terpisah dari ERP — lihat tombol Import Work Order kalau file yang Anda punya adalah export Order).',
      );
    }

    const get = (row: ExcelJS.Row, header: string): ExcelJS.CellValue | undefined => {
      const idx = colIndex.get(header);
      return idx ? row.getCell(idx).value : undefined;
    };

    const rows: ParsedNotifRow[] = [];
    const totalRows = sheet.rowCount;
    for (let r = 2; r <= totalRows; r++) {
      const row = sheet.getRow(r);
      if (!row.hasValues) continue;

      rows.push({
        notificationNo: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.notification)),
        notifType: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.notifType)),
        notifDate: cellDate(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.notifDate)),
        orderNo: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.order)),
        description: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.description)),
        functionalLocation: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.functionalLocation)),
        equipmentRaw: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.equipment)),
        plant: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.plant)),
        userStatus: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.userStatus)),
        systemStatus: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.systemStatus)),
        reportedBy: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.reportedBy)),
        priority: cellText(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.priority)),
        createdOn: cellDate(get(row, SAP_NOTIFICATION_COLUMN_HEADERS.createdOn)),
      });
    }

    if (rows.length > MAX_ROWS) {
      throw new BadRequestException(`File berisi ${rows.length} baris, melebihi batas ${MAX_ROWS} baris per upload — pecah file jadi beberapa bagian`);
    }
    if (rows.length === 0) {
      throw new BadRequestException('File tidak berisi baris data (hanya header, atau semua baris kosong)');
    }

    return rows;
  }

  private validateRow(row: ParsedNotifRow, tagMap: Map<string, { id: string }>): { severity: ImportRowSeverity; messages: string[]; equipmentId?: string } {
    if (!row.notificationNo) {
      return { severity: 'ERROR', messages: ['Kolom "Notification" kosong — baris tidak bisa diimport'] };
    }

    let severity: ImportRowSeverity = 'OK';
    const messages: string[] = [];

    // Belum punya Order itu VALID (notifikasi masih di tahap proses, belum eskalasi jadi Work
    // Order) — bukan error, cuma catatan informatif. Lihat analisis §1: 100% baris tanpa Order
    // konsisten dgn System Status tanpa suffix "ORAS".
    if (!row.orderNo) {
      messages.push('Notifikasi ini belum punya Work Order (masih tahap proses) — ini normal, bukan error');
    }

    let equipmentId: string | undefined;
    if (row.equipmentRaw) {
      const matched = tagMap.get(normalizeErpEquipmentTag(row.equipmentRaw));
      if (matched) {
        equipmentId = matched.id;
      } else {
        severity = 'WARNING';
        messages.push(`Tag equipment "${row.equipmentRaw}" tidak ditemukan di Master Equipment — masuk Antrian Belum Terhubung`);
      }
    } else {
      severity = 'WARNING';
      messages.push('Kolom "Equipment" kosong di file sumber — masuk Antrian Belum Terhubung');
    }

    const { recognized } = deriveNotificationLifecycleStage(row.systemStatus);
    if (!recognized) {
      severity = 'WARNING';
      messages.push(`Token pertama System Status ("${row.systemStatus ?? '-'}") tidak dikenali — tahap stepper di-default ke "Dalam Proses"`);
    }

    return { severity, messages, equipmentId };
  }

  async previewUpload(buffer: Buffer, filename: string, userId: string): Promise<NotifImportPreviewResultDto> {
    const parsedRows = await this.parseWorkbook(buffer);
    const tagMap = await this.equipmentService.findAllActiveEquipmentByTagUpper();

    const newRows: NewImportRow[] = parsedRows.map((row, idx) => {
      const { severity, messages, equipmentId } = this.validateRow(row, tagMap);
      const { stage } = deriveNotificationLifecycleStage(row.systemStatus);
      // Json field (ImportBatchRow.payload) tidak menerima Date mentah — simpan sebagai string
      // ISO (YYYY-MM-DD), pola sama WorkOrderImportService.previewUpload().
      const payload = {
        ...row,
        notifDate: row.notifDate ? row.notifDate.toISOString().slice(0, 10) : undefined,
        createdOn: row.createdOn ? row.createdOn.toISOString().slice(0, 10) : undefined,
        equipmentId,
        lifecycleStage: stage,
      } as Prisma.InputJsonValue;
      return { rowNumber: idx + 2, payload, severity, messages };
    });

    const checksum = createHash('sha256').update(buffer).digest('hex');
    const expiresAt = new Date(Date.now() + BATCH_EXPIRY_HOURS * 60 * 60 * 1000);

    const batch = await this.importBatchRepository.createBatchWithRows({
      entityType: 'NOTIFICATION',
      mode: ImportMode.UPDATE_OR_CREATE,
      filename,
      fileChecksum: checksum,
      createdById: userId,
      expiresAt,
      rows: newRows,
    });

    return this.toPreviewResult(batch);
  }

  private toPreviewResult(batch: { id: string; filename: string; totalRows: number; okRows: number; warningRows: number; errorRows: number; expiresAt: Date }): NotifImportPreviewResultDto {
    return {
      batchId: batch.id,
      filename: batch.filename,
      totalRows: batch.totalRows,
      okRows: batch.okRows,
      warningRows: batch.warningRows,
      errorRows: batch.errorRows,
      expiresAt: batch.expiresAt,
      canCommit: batch.errorRows === 0,
    };
  }

  async getBatch(batchId: string): Promise<NotifImportPreviewResultDto> {
    const batch = await this.importBatchRepository.findBatchById(batchId);
    if (!batch || batch.entityType !== 'NOTIFICATION') {
      throw new NotFoundException('Batch import Notification tidak ditemukan');
    }
    return this.toPreviewResult(batch);
  }

  /** Info "Data terakhir diupdate ..." di atas list — null kalau belum pernah ada import yang commit. */
  async getLastImportInfo(): Promise<NotifLastImportInfoDto> {
    const batch = await this.importBatchRepository.findLatestCommitted('NOTIFICATION');
    return {
      committedAt: batch?.committedAt ?? null,
      filename: batch?.filename ?? null,
      totalRows: batch?.totalRows ?? null,
      okRows: batch?.okRows ?? null,
      warningRows: batch?.warningRows ?? null,
      errorRows: batch?.errorRows ?? null,
    };
  }

  async listRows(batchId: string, query: QueryImportRowsDto): Promise<PaginatedResult<NotifImportBatchRowDto>> {
    const batch = await this.importBatchRepository.findBatchById(batchId);
    if (!batch || batch.entityType !== 'NOTIFICATION') {
      throw new NotFoundException('Batch import Notification tidak ditemukan');
    }
    const { rows, total } = await this.importBatchRepository.findRows(batchId, { severity: query.severity, skip: query.skip, take: query.limit });
    const data = rows.map(
      (r: { rowNumber: number; severity: ImportRowSeverity; messages: unknown; payload: unknown }): NotifImportBatchRowDto => ({
        rowNumber: r.rowNumber,
        severity: r.severity,
        messages: r.messages as string[],
        raw: r.payload as Record<string, unknown>,
      }),
    );
    return { data, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async commitBatch(batchId: string, userId: string): Promise<NotifImportCommitResultDto> {
    const batch = await this.importBatchRepository.findBatchById(batchId);
    if (!batch || batch.entityType !== 'NOTIFICATION') {
      throw new NotFoundException('Batch import Notification tidak ditemukan');
    }
    if (batch.status === 'COMMITTED') {
      throw new ConflictException('Batch ini sudah pernah di-commit sebelumnya');
    }
    if (batch.status === 'EXPIRED' || batch.expiresAt < new Date()) {
      throw new ConflictException('Batch sudah kedaluwarsa — lakukan preview ulang');
    }
    if (batch.errorRows > 0) {
      throw new BadRequestException('Masih ada baris ERROR — perbaiki file lalu preview ulang sebelum commit');
    }

    const rows = await this.importBatchRepository.findCommittableRows(batchId);

    // Di JSON payload, notifDate/createdOn tersimpan sebagai string ISO (YYYY-MM-DD) — lihat
    // catatan di previewUpload(). Tidak perlu diparse ke Date di sini, langsung dikirim sebagai
    // string ke jsonb_to_recordset (kolom ::date di SQL yang cast).
    type StoredNotifRowPayload = Omit<ParsedNotifRow, 'notifDate' | 'createdOn'> & {
      notifDate?: string;
      createdOn?: string;
      equipmentId?: string;
      lifecycleStage: string;
    };
    const parsedRows = (rows as { payload: any }[]).map((row) => ({
      id: randomUUID(),
      data: row.payload as StoredNotifRowPayload,
    }));

    try {
      const result = await this.prisma.$transaction(async (tx: any) => {
        const inputs: NotificationFullUpsertInput[] = parsedRows.map((r) => ({
          id: r.id,
          notificationNo: r.data.notificationNo!,
          notifType: r.data.notifType,
          notifDate: r.data.notifDate,
          description: r.data.description,
          userStatus: r.data.userStatus,
          systemStatus: r.data.systemStatus,
          lifecycleStage: r.data.lifecycleStage,
          reportedBy: r.data.reportedBy,
          priority: r.data.priority,
          equipmentId: r.data.equipmentId,
          equipmentTagRaw: r.data.equipmentRaw,
          functionalLocation: r.data.functionalLocation,
          plant: r.data.plant,
          createdOnErp: r.data.createdOn,
          importBatchId: batchId,
        }));

        let notificationCount = 0;
        let unmatchedCount = 0;
        for (const json of buildNotificationFullUpsertParams(inputs)) {
          const returned = (await tx.$queryRawUnsafe(NOTIFICATION_FULL_UPSERT_SQL, json)) as { id: string; unmatched: boolean }[];
          notificationCount += returned.length;
          unmatchedCount += returned.filter((r) => r.unmatched).length;
        }

        await tx.importBatch.update({ where: { id: batchId }, data: { status: 'COMMITTED', committedAt: new Date() } });

        return { notificationCount, unmatchedCount };
      }, COMMIT_TX_OPTIONS);

      return {
        batchId,
        status: 'COMMITTED',
        notificationCount: result.notificationCount,
        unmatchedCount: result.unmatchedCount,
        committedAt: new Date(),
      };
    } catch (err) {
      await this.importBatchRepository.updateStatus(batchId, 'FAILED');
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2028') {
        throw new ServiceUnavailableException('Commit timeout — coba lagi dalam beberapa saat');
      }
      throw err;
    }
  }
}

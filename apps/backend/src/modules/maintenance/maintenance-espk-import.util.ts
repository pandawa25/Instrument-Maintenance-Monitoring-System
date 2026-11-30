import * as ExcelJS from 'exceljs';
import { BadRequestException } from '@nestjs/common';

/**
 * Parser & util untuk Import ESPK (Corrective Maintenance) — lihat MaintenanceImportService.
 * Format sumber: export dari sistem e-SPK eksternal ("Draft SPK"), BUKAN export rapi seperti
 * SAP PM (work-order-import.service.ts). Ada beberapa baris judul/filter SEBELUM header
 * (judul laporan, info "Day/Date/Status/Date range"), jadi header row TIDAK selalu di baris 1 —
 * harus dicari (lihat findHeaderRow()). Konvensi upload: pakai file ASLI dari sistem ESPK
 * (26 kolom), tidak perlu diedit dulu — keputusan desain 30 Nov 2026 (lihat diskusi fitur ini).
 */

export const ESPK_REQUIRED_HEADERS = ['Reg Number', 'Area', 'Unit', 'Tag Number', 'Malfunction Report', 'Priority', 'Status'] as const;

// Kolom opsional — kalau ada dipakai, kalau tidak ada tetap jalan (beberapa varian export
// ESPK mungkin tidak selalu punya semua kolom ini).
const OPTIONAL_HEADERS = ['Issued Date', 'Action', 'Reported By', 'Sika Number', 'Finished At', 'Closed At'] as const;

const STATUS_MAP: Record<string, 'OPEN' | 'IN_PROGRESS' | 'COMPLETED'> = {
  NEW: 'OPEN',
  'IN PROGRESS': 'IN_PROGRESS',
  FINISHED: 'COMPLETED',
  CLOSED: 'COMPLETED',
};

// ESPK tidak punya level "Urgent" terpisah di sistem kita (Criticality cuma HIGH/MEDIUM/LOW) —
// Urgent & High digabung jadi HIGH (keputusan desain 30 Nov 2026).
const PRIORITY_MAP: Record<string, 'HIGH' | 'MEDIUM' | 'LOW'> = {
  URGENT: 'HIGH',
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
};

// Pemisah tag majemuk dalam 1 sel ("107-PI-019A/B/C", "120-FIC-031 A & C", "100-LI-604 dan 100-LI-606").
// "/" SENGAJA tidak otomatis memecah "A/B/C" di akhir tag (itu bukan multi-tag, itu 1 tag dengan
// banyak point) — lihat splitTagNumber() di bawah untuk heuristiknya.
const MULTI_SEP = /\s(?:&|dan)\s|,/;

function cellText(value: ExcelJS.CellValue): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'object') {
    const obj = value as any;
    if (Array.isArray(obj.richText)) return obj.richText.map((p: { text: string }) => p.text).join('').trim() || undefined;
    if (typeof obj.text === 'string') return obj.text.trim() || undefined;
    if (obj.result !== undefined) return cellText(obj.result);
  }
  const str = String(value).trim();
  return str || undefined;
}

/** Format "02-Nov-2026 10:09:53" (teks) ATAU Date asli (kalau cell sudah ter-parse Excel sbg date). */
function cellDateTime(value: ExcelJS.CellValue): Date | undefined {
  if (value instanceof Date) return value;
  const text = cellText(value);
  if (!text) return undefined;
  const parsed = new Date(text.replace(' ', 'T'));
  if (!isNaN(parsed.getTime())) return parsed;
  const parsed2 = new Date(text);
  return isNaN(parsed2.getTime()) ? undefined : parsed2;
}

export interface ParsedEspkRow {
  /** Baris asli di Excel (1-based, utk ditelusuri balik ke file sumber kalau ada masalah). */
  sourceRowNumber: number;
  /** >1 kalau baris ini hasil pecahan multi-tag ("107-PI-019A/B/C" -> 3 baris, subIndex 1/2/3). */
  subIndex: number;
  subTotal: number;
  spkNumberRaw: string;
  /** spkNumberRaw + suffix "-N" kalau subTotal > 1 — ini yang jadi nilai spkNumber final. */
  spkNumber: string;
  area: string;
  unit: string;
  tagNumberRaw: string;
  priorityEspk: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  statusEspk: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED';
  problemDescription?: string;
  actionTaken?: string;
  issuedAt?: Date;
  finishedAt?: Date;
  closedAt?: Date;
  reportedBy?: string;
  sikaNumber?: string;
}

/**
 * Pecah tag majemuk jadi beberapa tag individual. "A/B/C" di akhir SATU tag (mis.
 * "107-PI-019A/B/C") BUKAN multi-tag beneran — itu konvensi ESPK menyebut 3 instrumen
 * sejenis sekaligus TANPA mengulang prefix "107-PI-019". Heuristik: kalau bagian setelah "/"
 * cuma 1-2 karakter (huruf/angka, mis. "B", "C", "A1"), gabungkan balik ke prefix sebelumnya
 * (prefix = bagian sebelum huruf akhiran terakhir yang match). Kalau bagian setelah "/" jauh
 * lebih panjang / berbentuk tag lengkap sendiri (ada angka unit di depan), itu BENERAN tag
 * terpisah (mis. "100-LI-604 dan 100-LI-606").
 */
export function splitTagNumber(raw: string): string[] {
  const trimmed = raw.trim();
  if (!MULTI_SEP.test(trimmed) && !trimmed.includes('/')) return [trimmed];

  const parts = trimmed
    .split(/\s(?:&|dan)\s|,|\//)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length <= 1) return [trimmed];

  // Kalau SEMUA bagian setelah yang pertama pendek (<=3 karakter, mis. "B", "C", "A1") DAN
  // bagian pertama berbentuk tag lengkap (ada digit) -> ini sufiks "A/B/C", bukan multi-tag.
  const [first, ...rest] = parts;
  const looksLikeSuffixPattern = /\d/.test(first) && rest.every((p) => p.length <= 3 && !/^\d/.test(p));
  if (looksLikeSuffixPattern) return [trimmed];

  return parts;
}

/** Cari baris header di antara 20 baris pertama (preamble judul/filter bervariasi panjangnya). */
function findHeaderRow(sheet: ExcelJS.Worksheet): { rowNumber: number; colIndex: Map<string, number> } {
  const maxScan = Math.min(sheet.rowCount, 20);
  for (let r = 1; r <= maxScan; r++) {
    const row = sheet.getRow(r);
    const colIndex = new Map<string, number>();
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const text = cellText(cell.value);
      if (text && !colIndex.has(text)) colIndex.set(text, colNumber);
    });
    const hasAllRequired = ESPK_REQUIRED_HEADERS.every((h) => colIndex.has(h));
    if (hasAllRequired) return { rowNumber: r, colIndex };
  }
  throw new BadRequestException(
    `Format file tidak dikenali — baris header dengan kolom ${ESPK_REQUIRED_HEADERS.map((h) => `"${h}"`).join(', ')} ` +
      'tidak ditemukan di 20 baris pertama. Pastikan file adalah export asli sistem e-SPK ("Draft SPK ...xlsx"), bukan hasil edit manual.',
  );
}

export async function parseEspkWorkbookAsync(buffer: Buffer): Promise<ParsedEspkRow[]> {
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

  const { rowNumber: headerRowNumber, colIndex } = findHeaderRow(sheet);

  const get = (row: ExcelJS.Row, header: string): ExcelJS.CellValue | undefined => {
    const idx = colIndex.get(header);
    return idx ? row.getCell(idx).value : undefined;
  };

  const out: ParsedEspkRow[] = [];
  const totalRows = sheet.rowCount;
  for (let r = headerRowNumber + 1; r <= totalRows; r++) {
    const row = sheet.getRow(r);
    if (!row.hasValues) continue;

    const spkNumberRaw = cellText(get(row, 'Reg Number'));
    const tagNumberRaw = (cellText(get(row, 'Tag Number')) ?? '').trim();
    if (!spkNumberRaw && !tagNumberRaw) continue; // baris benar-benar kosong

    const statusEspkRaw = (cellText(get(row, 'Status')) ?? '').toUpperCase();
    const priorityEspkRaw = (cellText(get(row, 'Priority')) ?? '').toUpperCase();
    const tags = tagNumberRaw ? splitTagNumber(tagNumberRaw) : [''];

    tags.forEach((tag, i) => {
      out.push({
        sourceRowNumber: r,
        subIndex: i + 1,
        subTotal: tags.length,
        spkNumberRaw: spkNumberRaw ?? '',
        spkNumber: tags.length > 1 ? `${spkNumberRaw}-${i + 1}` : (spkNumberRaw ?? ''),
        area: cellText(get(row, 'Area')) ?? '',
        unit: cellText(get(row, 'Unit')) ?? '',
        tagNumberRaw: tag,
        priorityEspk: cellText(get(row, 'Priority')) ?? '',
        priority: PRIORITY_MAP[priorityEspkRaw] ?? 'MEDIUM',
        statusEspk: cellText(get(row, 'Status')) ?? '',
        status: STATUS_MAP[statusEspkRaw] ?? 'OPEN',
        problemDescription: cellText(get(row, 'Malfunction Report')),
        actionTaken: cellText(get(row, 'Action')),
        issuedAt: cellDateTime(get(row, 'Issued Date')),
        finishedAt: cellDateTime(get(row, 'Finished At')),
        closedAt: cellDateTime(get(row, 'Closed At')),
        reportedBy: cellText(get(row, 'Reported By')),
        sikaNumber: cellText(get(row, 'Sika Number')),
      });
    });
  }

  if (out.length === 0) {
    throw new BadRequestException('File tidak berisi baris data (hanya header/judul, atau semua baris kosong)');
  }

  return out;
}

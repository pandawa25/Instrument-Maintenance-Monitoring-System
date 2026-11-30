import * as ExcelJS from 'exceljs';
import { BadRequestException } from '@nestjs/common';
import { parseEspkWorkbookAsync, splitTagNumber } from './maintenance-espk-import.util';

describe('splitTagNumber — heuristik pecah tag majemuk', () => {
  it('tidak memecah 1 tag biasa', () => {
    expect(splitTagNumber('100-PT-201')).toEqual(['100-PT-201']);
  });

  it('TIDAK memecah sufiks point "A/B/C" di akhir 1 tag yang sama', () => {
    expect(splitTagNumber('107-PI-019A/B/C')).toEqual(['107-PI-019A/B/C']);
  });

  it('TIDAK memecah sufiks pendek "A & C"', () => {
    expect(splitTagNumber('120-FIC-031A & C')).toEqual(['120-FIC-031A & C']);
  });

  it('memecah 2 tag lengkap yang dipisah "dan"', () => {
    expect(splitTagNumber('100-LI-604 dan 100-LI-606')).toEqual(['100-LI-604', '100-LI-606']);
  });

  it('memecah 2 tag lengkap yang dipisah "/"', () => {
    expect(splitTagNumber('100-LI-604/100-LI-606')).toEqual(['100-LI-604', '100-LI-606']);
  });

  it('memecah tag yang dipisah koma', () => {
    expect(splitTagNumber('100-PT-201, 100-PT-202')).toEqual(['100-PT-201', '100-PT-202']);
  });
});

async function buildWorkbookBuffer(rows: (string | number)[][]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Draft SPK');
  // 2 baris preamble (judul laporan + filter) sebelum header, meniru format export ESPK asli.
  sheet.addRow(['Laporan Draft SPK']);
  sheet.addRow(['Filter: Day=All, Status=All']);
  rows.forEach((r) => sheet.addRow(r));
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

const HEADER = ['Reg Number', 'Area', 'Unit', 'Tag Number', 'Malfunction Report', 'Priority', 'Status', 'Reported By'];

describe('parseEspkWorkbookAsync', () => {
  it('menemukan header row meski ada baris judul/filter di atasnya, dan mapping status/priority', async () => {
    const buffer = await buildWorkbookBuffer([
      HEADER,
      ['SPK-001', 'Area A', 'Unit 1', '100-PT-201', 'Transmitter error', 'Urgent', 'NEW', ''],
      ['SPK-002', 'Area B', 'Unit 2', '100-LI-604 dan 100-LI-606', 'Level stuck', 'Low', 'FINISHED', 'budi'],
    ]);

    const result = await parseEspkWorkbookAsync(buffer);

    expect(result).toHaveLength(3); // baris ke-2 di-split jadi 2
    expect(result[0]).toMatchObject({ spkNumber: 'SPK-001', priority: 'HIGH', status: 'OPEN', tagNumberRaw: '100-PT-201' });
    expect(result[1]).toMatchObject({ spkNumber: 'SPK-002-1', tagNumberRaw: '100-LI-604', priority: 'LOW', status: 'COMPLETED' });
    expect(result[2]).toMatchObject({ spkNumber: 'SPK-002-2', tagNumberRaw: '100-LI-606' });
  });

  it('menolak file tanpa header yang dikenali', async () => {
    const buffer = await buildWorkbookBuffer([['Kolom A', 'Kolom B']]);
    await expect(parseEspkWorkbookAsync(buffer)).rejects.toThrow(BadRequestException);
  });

  it('menolak file yang semua barisnya kosong (hanya header)', async () => {
    const buffer = await buildWorkbookBuffer([HEADER]);
    await expect(parseEspkWorkbookAsync(buffer)).rejects.toThrow(BadRequestException);
  });
});

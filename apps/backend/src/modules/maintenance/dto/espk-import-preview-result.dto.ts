import { ApiProperty } from '@nestjs/swagger';

export class EspkImportPreviewResultDto {
  @ApiProperty({ description: 'ID batch — dipakai untuk lihat/edit baris & commit' })
  batchId!: string;

  @ApiProperty({ example: 'Draft_SPK_30-11-2026.xlsx' })
  filename!: string;

  @ApiProperty({ description: 'Jumlah baris hasil parse (setelah baris multi-tag dipecah, tidak termasuk header/baris kosong)' })
  totalRows!: number;

  @ApiProperty({ description: 'Baris siap di-commit (equipment/technician/failure category sudah lengkap, ATAU sudah pernah diimport sebelumnya)' })
  okRows!: number;

  @ApiProperty({ description: 'Saat ini selalu 0 — tidak dipakai di alur Import ESPK (lihat errorRows)' })
  warningRows!: number;

  @ApiProperty({ description: 'Baris belum lengkap (tag/teknisi/failure category belum terisi) — HARUS 0 sebelum bisa commit. Perbaiki lewat PATCH import/:batchId/rows/:rowNumber' })
  errorRows!: number;

  @ApiProperty({ description: 'Di antara okRows, berapa yang nomor ESPK-nya SUDAH ADA di sistem — baris ini dilewati otomatis saat commit (tidak ditulis ulang)' })
  skippedRows!: number;

  @ApiProperty({ description: 'Batas waktu batch ini masih boleh di-commit' })
  expiresAt!: Date;

  @ApiProperty({ description: 'true kalau errorRows === 0 (boleh langsung commit)' })
  canCommit!: boolean;
}

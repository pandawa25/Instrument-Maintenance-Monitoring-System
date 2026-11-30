import { ApiProperty } from '@nestjs/swagger';
import { ImportRowSeverity } from '@prisma/client';

export class EspkImportBatchRowDto {
  @ApiProperty({ description: 'Nomor urut baris HASIL PARSE (bukan nomor baris Excel asli — lihat raw.sourceRowNumber untuk itu)' })
  rowNumber!: number;

  @ApiProperty({ enum: ImportRowSeverity })
  severity!: ImportRowSeverity;

  @ApiProperty({ type: [String], description: 'Daftar field yang masih perlu diisi manual, mis. ["equipmentId","technicianId","failureCategory"]' })
  messages!: string[];

  @ApiProperty({ description: 'Semua data baris ini (raw ESPK + hasil resolve) — dipakai untuk ditampilkan & diedit di layar review' })
  raw!: Record<string, unknown>;
}

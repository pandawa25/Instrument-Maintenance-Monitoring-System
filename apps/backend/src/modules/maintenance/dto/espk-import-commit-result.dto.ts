import { ApiProperty } from '@nestjs/swagger';
import { ImportBatchStatus } from '@prisma/client';

export class EspkImportCommitResultDto {
  @ApiProperty()
  batchId!: string;

  @ApiProperty({ enum: ImportBatchStatus })
  status!: ImportBatchStatus;

  @ApiProperty({ description: 'Jumlah record Corrective Maintenance baru yang berhasil dibuat' })
  insertedCount!: number;

  @ApiProperty({ description: 'Jumlah baris yang dilewati karena nomor ESPK-nya sudah ada di sistem sebelumnya' })
  skippedCount!: number;

  @ApiProperty()
  committedAt!: Date;
}

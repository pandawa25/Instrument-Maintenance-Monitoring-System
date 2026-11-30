import { ApiProperty } from '@nestjs/swagger';

// Ringkasan batch Import ESPK TERKOMIT terakhir — dipakai info "Data terakhir diupdate ..."
// + rentang tanggal di atas list Corrective Maintenance. null kalau belum pernah ada import
// yang commit sama sekali (mis. environment baru).
export class EspkLastImportInfoDto {
  @ApiProperty({ nullable: true })
  committedAt!: Date | null;

  @ApiProperty({ nullable: true })
  filename!: string | null;

  @ApiProperty({ nullable: true, description: 'Jumlah baris yang benar-benar ter-insert (tidak termasuk yang dilewati karena duplikat nomor ESPK)' })
  insertedCount!: number | null;

  @ApiProperty({ nullable: true, description: 'Tanggal maintenance paling awal yang dicakup data batch ini' })
  dateFrom!: Date | null;

  @ApiProperty({ nullable: true, description: 'Tanggal maintenance paling akhir yang dicakup data batch ini' })
  dateTo!: Date | null;
}

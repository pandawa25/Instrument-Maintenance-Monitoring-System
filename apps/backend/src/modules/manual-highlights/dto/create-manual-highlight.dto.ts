import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

// Catatan: status TIDAK ada di sini secara sengaja — entry baru selalu mulai dari OPEN
// (lihat default di schema.prisma), diubah belakangan lewat PATCH (UpdateManualHighlightDto).
// createdById juga tidak di sini — diambil dari JWT user yang sedang login (CurrentUser),
// konsisten dengan pola createdById di CreateMaintenanceDto.
export class CreateManualHighlightDto {
  @ApiProperty({ example: 'Perbaikan panel listrik gudang spare part', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @ApiProperty({ required: false, maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ required: false, example: '2026-12-05' })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiProperty({ required: false, description: 'UUID Equipment — opsional, tidak semua pekerjaan terkait 1 equipment' })
  @IsOptional()
  @IsUUID()
  equipmentId?: string;
}

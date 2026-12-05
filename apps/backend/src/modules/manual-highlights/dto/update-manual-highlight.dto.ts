import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { ManualHighlightStatus } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
import { CreateManualHighlightDto } from './create-manual-highlight.dto';

// Status DIBUKA di sini (bukan di Create) — begitu entry dibuat, user mengubah progress-nya
// lewat PATCH ini. Set ke COMPLETED/CANCELLED membuat entry otomatis hilang dari daftar
// gabungan /highlights (lihat HighlightsRepository.findHighlightedManual()), konsisten dengan
// perilaku auto-unhighlight CM/PM/WO saat status-nya jadi Done — TANPA menghapus record (data
// tetap ada, hanya disembunyikan dari daftar aktif).
export class UpdateManualHighlightDto extends PartialType(CreateManualHighlightDto) {
  @ApiPropertyOptional({ enum: ManualHighlightStatus })
  @IsOptional()
  @IsEnum(ManualHighlightStatus)
  status?: ManualHighlightStatus;
}

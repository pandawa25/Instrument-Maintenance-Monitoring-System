import { ApiPropertyOptional } from '@nestjs/swagger';
import { FailureCategory, FailureMode } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

/**
 * Isi 1 baris yang masih ERROR di layar review — field di sini SELALU opsional (PATCH
 * partial, hanya kirim yang mau diubah). Dipakai utk melengkapi equipmentId/technicianId/
 * failureCategory yang TIDAK BISA di-auto-fill dari file ESPK (lihat MaintenanceImportService).
 */
export class UpdateEspkImportRowDto {
  @ApiPropertyOptional({ description: 'UUID Equipment hasil pencarian manual (Tag Number ESPK tidak match/bukan tag instrumen)' })
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  @ApiPropertyOptional({ description: 'UUID User (technician) — ESPK tidak dipetakan otomatis, selalu dipilih manual' })
  @IsOptional()
  @IsUUID()
  technicianId?: string;

  @ApiPropertyOptional({ enum: FailureCategory })
  @IsOptional()
  @IsEnum(FailureCategory)
  failureCategory?: FailureCategory;

  @ApiPropertyOptional({ enum: FailureMode })
  @IsOptional()
  @IsEnum(FailureMode)
  failureMode?: FailureMode;
}

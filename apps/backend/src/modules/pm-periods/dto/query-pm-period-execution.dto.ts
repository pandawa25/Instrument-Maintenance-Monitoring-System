import { ApiPropertyOptional } from '@nestjs/swagger';
import { PmExecutionStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

// Basis tanggal untuk dateFrom/dateTo — sama pola dengan DATE_FIELD_OPTIONS di
// Corrective Maintenance (query-maintenance.dto.ts): plannedDate (dari PmPeriod,
// kapan DIJADWALKAN) vs executionDate (dari PmPeriodExecution, kapan BENAR-BENAR
// dikerjakan vendor — nullable, hanya terisi setelah eksekusi diisi).
export const PM_EXECUTION_DATE_FIELD_OPTIONS = ['plannedDate', 'executionDate'] as const;
export type PmExecutionDateField = (typeof PM_EXECUTION_DATE_FIELD_OPTIONS)[number];

// Filter untuk list flat "Aktivitas PM" (GET /pm-period-executions) — lintas
// program/vendor/periode, analog QueryMaintenanceDto di module Corrective Maintenance.
export class QueryPmPeriodExecutionDto extends PaginationQueryDto {
  // Default sort: tanggal rencana terbaru dulu (bukan createdAt) — konsisten dengan
  // QueryMaintenanceDto yang default ke maintenanceDate.
  sortBy: string = 'plannedDate';

  @ApiPropertyOptional({ description: 'Filter tanggal mulai (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'Filter tanggal akhir (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({
    enum: PM_EXECUTION_DATE_FIELD_OPTIONS,
    default: 'plannedDate',
    description: 'Kolom tanggal untuk dateFrom/dateTo: tanggal rencana (periode) atau tanggal eksekusi aktual',
  })
  @IsOptional()
  @IsIn(PM_EXECUTION_DATE_FIELD_OPTIONS)
  dateField?: PmExecutionDateField;

  @ApiPropertyOptional({ description: 'Filter berdasarkan UUID Area (area equipment)' })
  @IsOptional()
  @IsUUID()
  areaId?: string;

  @ApiPropertyOptional({ description: 'Filter berdasarkan UUID Vendor' })
  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @ApiPropertyOptional({ description: 'Filter berdasarkan UUID PM Program' })
  @IsOptional()
  @IsUUID()
  pmProgramId?: string;

  @ApiPropertyOptional({ description: 'Filter berdasarkan UUID Equipment' })
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  @ApiPropertyOptional({ enum: PmExecutionStatus })
  @IsOptional()
  @IsEnum(PmExecutionStatus)
  status?: PmExecutionStatus;
}

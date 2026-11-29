import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional } from 'class-validator';
import { TREND_SOURCES, type TrendSource } from './get-trend-query.dto';

// `from`/`to` opsional (bukan wajib spt GetTrendQueryDto) supaya endpoint ini tetap
// backward-compatible kalau suatu saat dipanggil tanpa filter tanggal — tapi
// DashboardPage (frontend) SELALU mengirim keduanya, ikut DateRangePicker yang sama
// dipakai TrendChart, supaya "Maintenance by Area" & "Corrective Maintenance by
// Failure Category" konsisten dengan rentang tanggal yang sedang dilihat user.
export class GetChartsQueryDto {
  @ApiPropertyOptional({ example: '2026-10-01', description: 'Tanggal mulai rentang (YYYY-MM-DD, inklusif) — hanya memengaruhi chart berbasis kejadian (Maintenance by Area, Failure Category); PM Compliance & Sebaran Equipment tidak terpengaruh (snapshot kondisi saat ini, bukan aktivitas dalam periode).' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-10-31', description: 'Tanggal akhir rentang (YYYY-MM-DD, inklusif)' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({
    enum: TREND_SOURCES,
    default: 'all',
    description: 'Filter Semua/Corrective/Preventive — hanya memengaruhi breakdown Maintenance by Area (correctiveCount/preventiveCount).',
  })
  @IsOptional()
  @IsIn(TREND_SOURCES)
  source?: TrendSource;
}

import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class QueryPmProgramCoverageDto {
  @ApiProperty({ example: 2026, description: 'Tahun kalender untuk dihitung cakupannya (berdasarkan Tanggal Rencana Periode)' })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;
}

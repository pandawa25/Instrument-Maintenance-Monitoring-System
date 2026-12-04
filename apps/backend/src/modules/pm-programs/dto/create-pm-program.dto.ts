import { ApiProperty } from '@nestjs/swagger';
import { PmEquipmentScopeMode, PmFrequencyUnit, PmProgramStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PmChecklistItemInputDto } from './pm-checklist-item-input.dto';

export class CreatePmProgramDto {
  @ApiProperty({ example: 'PM ATG 3 Bulanan', maxLength: 150 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiProperty({ example: 3, description: 'Nilai interval frekuensi' })
  @IsInt()
  @Min(1)
  frequencyValue!: number;

  @ApiProperty({ enum: PmFrequencyUnit, example: PmFrequencyUnit.MONTH })
  @IsEnum(PmFrequencyUnit)
  frequencyUnit!: PmFrequencyUnit;

  @ApiProperty({ description: 'UUID Vendor pelaksana' })
  @IsUUID()
  vendorId!: string;

  @ApiProperty({ example: '2026-01-01', description: 'Tanggal mulai berlaku / acuan Periode 1' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ enum: PmProgramStatus, default: PmProgramStatus.ACTIVE, required: false })
  @IsOptional()
  @IsEnum(PmProgramStatus)
  status?: PmProgramStatus;

  @ApiProperty({ required: false, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;

  @ApiProperty({
    enum: PmEquipmentScopeMode,
    default: PmEquipmentScopeMode.FULL,
    required: false,
    description:
      'FULL (default) = equipment Program sama untuk semua Periode (auto-sync aktif, perilaku lama). ' +
      'PER_PERIOD = equipment Program jadi pool master, tiap Periode pilih subset sendiri saat dibuat. ' +
      'Tidak bisa diubah lagi setelah Program punya Periode.',
  })
  @IsOptional()
  @IsEnum(PmEquipmentScopeMode)
  equipmentScopeMode?: PmEquipmentScopeMode;

  @ApiProperty({
    example: 2024,
    required: false,
    description: 'Wajib diisi untuk mode PER_PERIOD — tahun mulai cakupan kontrak (ditentukan user, bukan otomatis)',
  })
  @ValidateIf((dto) => dto.equipmentScopeMode === PmEquipmentScopeMode.PER_PERIOD)
  @IsInt()
  @Min(2000)
  @Max(2100)
  coverageStartYear?: number;

  @ApiProperty({
    example: 2028,
    required: false,
    description: 'Wajib diisi untuk mode PER_PERIOD — tahun akhir cakupan kontrak (>= coverageStartYear)',
  })
  @ValidateIf((dto) => dto.equipmentScopeMode === PmEquipmentScopeMode.PER_PERIOD)
  @IsInt()
  @Min(2000)
  @Max(2100)
  coverageEndYear?: number;

  @ApiProperty({
    type: [String],
    description:
      'Daftar UUID Equipment yang dicakup program ini. Untuk mode PER_PERIOD, ini adalah pool master — ' +
      'equipment aktual tiap Periode dipilih terpisah saat Periode dibuat.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  equipmentIds!: string[];

  @ApiProperty({ type: [PmChecklistItemInputDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PmChecklistItemInputDto)
  checklistItems?: PmChecklistItemInputDto[];
}

import { ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationLifecycleStage } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

// Filter khusus modul Notification. `search` (dari PaginationQueryDto) mencari di
// Notification No./Deskripsi — lihat NotificationsRepository.buildWhere().
export class QueryNotificationDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter UUID Equipment' })
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  @ApiPropertyOptional({ description: 'Filter UUID Area (lewat equipment.areaId)' })
  @IsOptional()
  @IsUUID()
  areaId?: string;

  @ApiPropertyOptional({
    enum: NotificationLifecycleStage,
    description: 'Filter tahap siklus (dipicu klik node stepper di UI)',
  })
  @IsOptional()
  @IsEnum(NotificationLifecycleStage)
  lifecycleStage?: NotificationLifecycleStage;

  @ApiPropertyOptional({ description: 'Filter Notifictn type persis (mis. M1/M2/M3) — nilai dari GET /notifications/notif-types' })
  @IsOptional()
  @IsString()
  notifType?: string;

  @ApiPropertyOptional({ description: 'Filter Notif.date >= tanggal ini (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'Filter Notif.date <= tanggal ini (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({
    description: 'true = hanya notifikasi yang BELUM punya Work Order sama sekali (masih tahap proses notifikasi)',
  })
  @IsOptional()
  // Query string selalu string ("true"/"false") — pola sama QueryWorkOrderDto.unmatchedOnly.
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  withoutWorkOrderOnly?: boolean;

  @ApiPropertyOptional({
    description: 'true = hanya notifikasi yang equipmentId-nya belum ter-link ("Antrian Belum Terhubung")',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unmatchedOnly?: boolean;
}

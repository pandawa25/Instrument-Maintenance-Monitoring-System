import { BadRequestException, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionModule } from '@prisma/client';
import { NotificationsService } from './notifications.service';
import { NotificationImportService } from './notification-import.service';
import { QueryNotificationDto } from './dto/query-notification.dto';
import { QueryImportRowsDto } from '../work-orders/dto/query-import-rows.dto';
import { NotifLastImportInfoDto } from './dto/notif-last-import-info.dto';
import { NotifImportPreviewResultDto } from './dto/notif-import-preview-result.dto';
import { NotifImportCommitResultDto } from './dto/notif-import-commit-result.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { AuditLog } from '../../common/decorators/audit-log.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

// Modul Notification — "saudara" Work Order (lihat WorkOrdersController), ERP-nya ternyata
// punya export terpisah (lihat catatan di schema.prisma model Notification). Permission TETAP
// pakai PermissionModule.WORK_ORDER yang sama (1 modul gabungan "Notification & Work Order",
// Admin & Teknisi default — lihat seed.ts), bukan modul permission baru.
@ApiTags('Work Order & Notification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly service: NotificationsService,
    private readonly importService: NotificationImportService,
  ) {}

  @Get()
  @RequirePermission(PermissionModule.WORK_ORDER, 'view')
  @ApiOperation({ summary: 'List Notification — filter equipment/area/lifecycleStage/tanggal/withoutWorkOrderOnly, pagination' })
  findAll(@Query() query: QueryNotificationDto) {
    return this.service.findAll(query);
  }

  @Get('stage-counts')
  @RequirePermission(PermissionModule.WORK_ORDER, 'view')
  @ApiOperation({ summary: 'Jumlah per tahap siklus (IN_PROCESS/COMPLETED) untuk stepper di atas list' })
  getStageCounts(@Query() query: QueryNotificationDto) {
    return this.service.getStageCounts(query);
  }

  // Path statis WAJIB didaftarkan sebelum ":id" di bawah — sama catatannya seperti modul lain.

  @Get('notif-types')
  @RequirePermission(PermissionModule.WORK_ORDER, 'view')
  @ApiOperation({ summary: 'Daftar distinct Notifictn type (non-null) dari data yang sudah ter-import, untuk dropdown filter' })
  getNotifTypes(): Promise<string[]> {
    return this.service.getNotifTypes();
  }

  @Get('last-import')
  @RequirePermission(PermissionModule.WORK_ORDER, 'view')
  @ApiOperation({ summary: 'Info batch import ERP terakhir yang sukses commit — ditampilkan di atas list ("Data terakhir diupdate ...")' })
  getLastImportInfo(): Promise<NotifLastImportInfoDto> {
    return this.importService.getLastImportInfo();
  }

  @Post('import/preview')
  @RequirePermission(PermissionModule.WORK_ORDER, 'create')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Tahap 1: upload & validasi export Notification SAP PM (26 kolom, maks 1000 baris, BEDA dari export ' +
      'Work Order 36 kolom) — belum menyimpan apa pun. Deteksi kolom otomatis dari header row. ' +
      'Lihat ringkasan hasilnya, lalu commit lewat POST import/:batchId/commit',
  })
  async previewImport(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<NotifImportPreviewResultDto> {
    if (!file) {
      throw new BadRequestException('File tidak ditemukan — pastikan field form-data bernama "file"');
    }
    return this.importService.previewUpload(file.buffer, file.originalname, user.id);
  }

  @Get('import/:batchId')
  @RequirePermission(PermissionModule.WORK_ORDER, 'create')
  @ApiOperation({ summary: 'Ringkasan satu batch import (status, jumlah OK/warning/error)' })
  getImportBatch(@Param('batchId', ParseUuidPipe) batchId: string) {
    return this.importService.getBatch(batchId);
  }

  @Get('import/:batchId/rows')
  @RequirePermission(PermissionModule.WORK_ORDER, 'create')
  @ApiOperation({ summary: 'Daftar baris satu batch import, bisa difilter per severity' })
  listImportRows(@Param('batchId', ParseUuidPipe) batchId: string, @Query() query: QueryImportRowsDto) {
    return this.importService.listRows(batchId, query);
  }

  @Post('import/:batchId/commit')
  @RequirePermission(PermissionModule.WORK_ORDER, 'create')
  @AuditLog('Notification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Tahap 2: commit batch yang sudah di-preview — upsert Notification (by notificationNo, SUMBER OTORITATIF ' +
      'field kaya: description/status/dst) untuk semua baris OK+WARNING dalam satu transaksi. ' +
      'Ditolak kalau masih ada baris ERROR',
  })
  commitImport(
    @Param('batchId', ParseUuidPipe) batchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<NotifImportCommitResultDto> {
    return this.importService.commitBatch(batchId, user.id);
  }

  @Get(':id')
  @RequirePermission(PermissionModule.WORK_ORDER, 'view')
  @ApiOperation({ summary: 'Detail satu Notification (+ daftar Work Order terkait kalau sudah ada)' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.service.findOne(id);
  }
}

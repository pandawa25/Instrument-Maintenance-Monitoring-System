import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionModule } from '@prisma/client';
import type { Response } from 'express';
import { MaintenanceService } from './maintenance.service';
import { MaintenanceImportService } from './maintenance-import.service';
import { CreateMaintenanceDto } from './dto/create-maintenance.dto';
import { UpdateMaintenanceDto } from './dto/update-maintenance.dto';
import { QueryMaintenanceDto } from './dto/query-maintenance.dto';
import { QueryImportRowsDto } from './dto/query-import-rows.dto';
import { EspkImportPreviewResultDto } from './dto/espk-import-preview-result.dto';
import { EspkImportCommitResultDto } from './dto/espk-import-commit-result.dto';
import { EspkLastImportInfoDto } from './dto/espk-last-import-info.dto';
import { UpdateEspkImportRowDto } from './dto/update-espk-import-row.dto';
import { ToggleHighlightDto } from '../../common/dto/toggle-highlight.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { AuditLog } from '../../common/decorators/audit-log.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Corrective Maintenance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('maintenance')
export class MaintenanceController {
  constructor(
    private readonly maintenanceService: MaintenanceService,
    private readonly importService: MaintenanceImportService,
  ) {}

  @Get()
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'view')
  @ApiOperation({ summary: 'List corrective maintenance — filter date range/area/equipment/status, pagination' })
  findAll(@Query() query: QueryMaintenanceDto) {
    return this.maintenanceService.findAll(query);
  }

  // NOTE: path statis (dashboard/*, export) WAJIB didaftarkan sebelum ":id" di bawah —
  // kalau tidak, Nest akan menganggap "dashboard"/"export" sebagai value :id.

  @Get('dashboard/summary')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'view')
  @ApiOperation({ summary: '4 KPI card teratas (Open/Overdue, Completed+trend, Waiting Material, Total+trend)' })
  getKpiSummary() {
    return this.maintenanceService.getKpiSummary();
  }

  @Get('dashboard/status-counts')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'view')
  @ApiOperation({ summary: 'Count per status untuk badge tab filter (Semua/Open/In Progress/.../Cancelled)' })
  getStatusCounts(@Query() query: QueryMaintenanceDto) {
    return this.maintenanceService.getStatusCounts(query);
  }

  @Get('export')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'view')
  @ApiOperation({ summary: 'Export Excel data corrective maintenance sesuai filter yang aktif' })
  async exportExcel(@Query() query: QueryMaintenanceDto, @Res({ passthrough: true }) res: Response) {
    const buffer = await this.maintenanceService.exportToExcel(query);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="corrective-maintenance-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    });
    return new StreamableFile(buffer);
  }

  @Get('last-import')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'view')
  @ApiOperation({ summary: 'Info batch Import ESPK TERKOMIT terakhir + rentang tanggal datanya ("Data terakhir diupdate ...")' })
  getLastImportInfo(): Promise<EspkLastImportInfoDto> {
    return this.importService.getLastImportInfo();
  }

  // Import ESPK: path statis ("import/...") WAJIB didaftarkan sebelum ":id" di bawah — sama
  // catatannya seperti dashboard/export di atas, kalau tidak Nest menganggap "import" value :id.

  @Post('import/preview')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'create')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Tahap 1: upload & validasi export sistem e-SPK ("Draft SPK", header baris dideteksi otomatis) — ' +
      'belum menyimpan apa pun. Baris dengan nomor ESPK yang sudah ada di sistem otomatis dilewati (tidak ditulis ulang)',
  })
  async previewEspkImport(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EspkImportPreviewResultDto> {
    if (!file) {
      throw new BadRequestException('File tidak ditemukan — pastikan field form-data bernama "file"');
    }
    return this.importService.previewUpload(file.buffer, file.originalname, user.id);
  }

  @Get('import/:batchId')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'create')
  @ApiOperation({ summary: 'Ringkasan satu batch Import ESPK (status, jumlah OK/warning/error/skipped)' })
  getImportBatch(@Param('batchId', ParseUuidPipe) batchId: string) {
    return this.importService.getBatch(batchId);
  }

  @Get('import/:batchId/rows')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'create')
  @ApiOperation({ summary: 'Daftar baris satu batch Import ESPK untuk layar review, bisa difilter per severity' })
  listImportRows(@Param('batchId', ParseUuidPipe) batchId: string, @Query() query: QueryImportRowsDto) {
    return this.importService.listRows(batchId, query);
  }

  @Patch('import/:batchId/rows/:rowNumber')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'create')
  @ApiOperation({
    summary:
      'Lengkapi manual 1 baris ERROR (equipmentId/technicianId/failureCategory/failureMode) — satu-satunya ' +
      'cara baris pindah dari ERROR ke OK, karena ESPK tidak menyediakan data ini',
  })
  updateImportRow(
    @Param('batchId', ParseUuidPipe) batchId: string,
    @Param('rowNumber', ParseIntPipe) rowNumber: number,
    @Body() dto: UpdateEspkImportRowDto,
  ) {
    return this.importService.updateRow(batchId, rowNumber, dto);
  }

  @Post('import/:batchId/commit')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'create')
  @AuditLog('CorrectiveMaintenance')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Tahap 2: commit batch yang sudah di-preview — insert semua baris OK (nomor ESPK baru) dalam satu ' +
      'transaksi. Ditolak kalau masih ada baris ERROR',
  })
  commitImport(
    @Param('batchId', ParseUuidPipe) batchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EspkImportCommitResultDto> {
    return this.importService.commitBatch(batchId, user.id);
  }

  @Get(':id')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'view')
  @ApiOperation({ summary: 'Detail satu corrective maintenance' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.maintenanceService.findOne(id);
  }

  @Post()
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'create')
  @AuditLog('CorrectiveMaintenance')
  @ApiOperation({ summary: 'Catat corrective maintenance baru' })
  create(@Body() dto: CreateMaintenanceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.maintenanceService.create(dto, user.id);
  }

  @Patch(':id')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'edit')
  @AuditLog('CorrectiveMaintenance')
  @ApiOperation({ summary: 'Update corrective maintenance' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateMaintenanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.maintenanceService.update(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'delete')
  @AuditLog('CorrectiveMaintenance')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete corrective maintenance' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.maintenanceService.remove(id, user.id);
  }

  @Patch(':id/highlight')
  @RequirePermission(PermissionModule.CORRECTIVE_MAINTENANCE, 'edit')
  @AuditLog('CorrectiveMaintenance')
  @ApiOperation({ summary: 'Toggle Highlight Pekerjaan — ditolak kalau status sudah Completed/Cancelled' })
  setHighlighted(@Param('id', ParseUuidPipe) id: string, @Body() dto: ToggleHighlightDto) {
    return this.maintenanceService.setHighlighted(id, dto.isHighlighted);
  }
}

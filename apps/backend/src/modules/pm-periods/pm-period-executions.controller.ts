import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionModule } from '@prisma/client';
import { PmPeriodExecutionsService } from './pm-period-executions.service';
import { UpdatePmPeriodExecutionDto } from './dto/update-pm-period-execution.dto';
import { QueryPmPeriodExecutionDto } from './dto/query-pm-period-execution.dto';
import { ToggleHighlightDto } from '../../common/dto/toggle-highlight.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { AuditLog } from '../../common/decorators/audit-log.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

// Modul ini sengaja dipisah dari PM_PROGRAM: Vendor hanya boleh mengisi hasil
// eksekusi per periode (PM_EXECUTION), TIDAK boleh mengubah metadata program
// (judul/vendor/frekuensi/jadwal) — lihat desain matriks role di PermissionsService.
@ApiTags('PM Period Executions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('pm-period-executions')
export class PmPeriodExecutionsController {
  constructor(private readonly service: PmPeriodExecutionsService) {}

  // Route statis ("" di sini, "GET /pm-period-executions") WAJIB didaftarkan sebelum
  // ":id" di bawah — kalau tidak, Nest akan cocokkan salah (lihat catatan yang sama di
  // MaintenanceController untuk "dashboard/*"/"export").
  @Get()
  @RequirePermission(PermissionModule.PM_EXECUTION, 'view')
  @ApiOperation({ summary: 'List flat "Aktivitas PM" lintas program/vendor/periode — filter tanggal/area/vendor/status, pagination' })
  findAll(@Query() query: QueryPmPeriodExecutionDto) {
    return this.service.findAll(query);
  }

  // Route statis lain — HARUS didaftarkan sebelum ":id" di bawah (lihat catatan
  // di atas untuk alasan yang sama).
  @Get('status-counts')
  @RequirePermission(PermissionModule.PM_EXECUTION, 'view')
  @ApiOperation({ summary: 'Count per status untuk summary card halaman Aktivitas PM — ikut filter aktif' })
  getStatusCounts(@Query() query: QueryPmPeriodExecutionDto) {
    return this.service.getStatusCounts(query);
  }

  @Get(':id')
  @RequirePermission(PermissionModule.PM_EXECUTION, 'view')
  @ApiOperation({ summary: 'Detail 1 baris eksekusi (1 equipment dalam 1 periode)' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @RequirePermission(PermissionModule.PM_EXECUTION, 'edit')
  @AuditLog('PmPeriodExecution')
  @ApiOperation({ summary: 'Isi/update hasil eksekusi PM untuk 1 equipment + hasil checklist' })
  update(@Param('id', ParseUuidPipe) id: string, @Body() dto: UpdatePmPeriodExecutionDto) {
    return this.service.update(id, dto);
  }

  @Patch(':id/highlight')
  @RequirePermission(PermissionModule.PM_EXECUTION, 'edit')
  @AuditLog('PmPeriodExecution')
  @ApiOperation({ summary: 'Toggle Highlight Pekerjaan — ditolak kalau status sudah Completed' })
  setHighlighted(@Param('id', ParseUuidPipe) id: string, @Body() dto: ToggleHighlightDto) {
    return this.service.setHighlighted(id, dto.isHighlighted);
  }
}

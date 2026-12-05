import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionModule } from '@prisma/client';
import { ManualHighlightsService } from './manual-highlights.service';
import { CreateManualHighlightDto } from './dto/create-manual-highlight.dto';
import { UpdateManualHighlightDto } from './dto/update-manual-highlight.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { AuditLog } from '../../common/decorators/audit-log.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

// Permission module HIGHLIGHT di sini HANYA mengatur CRUD entry manual — TIDAK mengatur akses
// baca gabungan /highlights (lihat HighlightsController, tetap tanpa @RequirePermission karena
// tiap section difilter sendiri di HighlightsService).
@ApiTags('Highlight Pekerjaan — Manual')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('manual-highlights')
export class ManualHighlightsController {
  constructor(private readonly service: ManualHighlightsService) {}

  @Get(':id')
  @RequirePermission(PermissionModule.HIGHLIGHT, 'view')
  @ApiOperation({ summary: 'Detail satu entry Highlight manual — dipakai untuk prefill form edit' })
  findOne(@Param('id', ParseUuidPipe) id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @RequirePermission(PermissionModule.HIGHLIGHT, 'create')
  @AuditLog('ManualHighlight')
  @ApiOperation({ summary: 'Buat entry Highlight manual baru — untuk pekerjaan di luar CM/PM/Work Order' })
  create(@Body() dto: CreateManualHighlightDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(dto, user.id);
  }

  @Patch(':id')
  @RequirePermission(PermissionModule.HIGHLIGHT, 'edit')
  @AuditLog('ManualHighlight')
  @ApiOperation({ summary: 'Update entry Highlight manual — termasuk ubah status (Selesai/Batal menghilangkannya dari daftar aktif)' })
  update(@Param('id', ParseUuidPipe) id: string, @Body() dto: UpdateManualHighlightDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission(PermissionModule.HIGHLIGHT, 'delete')
  @AuditLog('ManualHighlight')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hapus entry Highlight manual (soft delete) — mis. salah input' })
  remove(@Param('id', ParseUuidPipe) id: string) {
    return this.service.remove(id);
  }
}

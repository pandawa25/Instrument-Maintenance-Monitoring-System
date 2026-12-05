import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PermissionModule } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import { GetTrendQueryDto } from './dto/get-trend-query.dto';
import { GetChartsQueryDto } from './dto/get-charts-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermission(PermissionModule.DASHBOARD, 'view')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Angka ringkasan untuk summary card Dashboard' })
  getSummary() {
    return this.dashboardService.getSummary();
  }

  @Get('charts')
  @ApiOperation({
    summary:
      'Data untuk chart Dashboard (tren bulanan, per area, per kategori, PM compliance). ' +
      '`from`/`to`/`source` opsional — lihat GetChartsQueryDto untuk cakupan tiap field.',
  })
  getCharts(@Query() query: GetChartsQueryDto) {
    // `to` inklusif di level hari, sama seperti GET /dashboard/trend.
    const from = query.from ? new Date(`${query.from}T00:00:00`) : undefined;
    const to = query.to ? new Date(`${query.to}T23:59:59.999`) : undefined;
    return this.dashboardService.getCharts(from, to, query.source);
  }

  @Get('recent')
  @ApiOperation({ summary: '10 corrective maintenance terbaru + periode PM yang masih pending' })
  getRecent() {
    return this.dashboardService.getRecent();
  }

  @Get('kpi')
  @ApiOperation({ summary: 'KPI: MTTR, MTBF, PM Compliance Rate — overall, per Area, per Instrument' })
  @ApiQuery({ name: 'months', required: false, description: 'Rentang trailing bulan (default 12)', example: 12 })
  getKpi(@Query('months') months?: string) {
    return this.dashboardService.getKpi(months ? Number(months) : undefined);
  }

  @Get('trend')
  @ApiOperation({
    summary:
      'Time series harian 1 metric dalam rentang tanggal tertentu — dipakai saat kotak summary ' +
      'clickable di tab Dashboard diklik (ganti isi "Grafik Performa")',
  })
  getTrend(@Query() query: GetTrendQueryDto) {
    const from = new Date(`${query.from}T00:00:00`);
    // `to` inklusif di level hari — majukan ke akhir hari itu supaya baris dengan jam apa pun
    // di tanggal `to` tetap ikut terhitung.
    const to = new Date(`${query.to}T23:59:59.999`);
    return this.dashboardService.getTrend(query.metric, from, to, query.source);
  }

  @Get('health-index')
  @ApiOperation({ summary: 'Instrument Health Index — skor komposit dari MTTR/MTBF/failure frequency/criticality per instrument' })
  @ApiQuery({ name: 'months', required: false, description: 'Rentang trailing bulan (default 12)', example: 12 })
  getHealthIndex(@Query('months') months?: string) {
    return this.dashboardService.getHealthIndex(months ? Number(months) : undefined);
  }

  @Get('readiness')
  @ApiOperation({
    summary:
      'Instrument Readiness — snapshot kondisi SAAT INI per equipment (Ready/Maintenance ' +
      'Required/Degraded/Down/Standby), beda dari health-index yang berbasis histori',
  })
  getReadiness() {
    return this.dashboardService.getReadiness();
  }
}

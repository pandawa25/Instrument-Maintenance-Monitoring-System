import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Query mentah untuk fitur Highlight Pekerjaan — gabungan 3 sumber (Corrective Maintenance,
 * PM Period Execution, Work Order) yang is_highlighted = true. Field yang diambil SENGAJA
 * minimal (hanya yang dipakai di halaman /highlights) — field lengkap tetap di halaman
 * detail asli masing-masing modul (klik baris → link ke sana, lihat HighlightsService).
 */
@Injectable()
export class HighlightsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findHighlightedCm() {
    return this.prisma.correctiveMaintenance.findMany({
      where: { isHighlighted: true, deletedAt: null },
      orderBy: { maintenanceDate: 'desc' },
      select: {
        id: true,
        maintenanceDate: true,
        problemDescription: true,
        status: true,
        equipment: { select: { tagNumber: true, service: true } },
      },
    });
  }

  findHighlightedPmExecution() {
    return this.prisma.pmPeriodExecution.findMany({
      where: { isHighlighted: true, deletedAt: null },
      orderBy: { executionDate: 'desc' },
      select: {
        id: true,
        executionDate: true,
        status: true,
        equipment: { select: { tagNumber: true, service: true } },
        pmPeriod: { select: { periodNumber: true, pmProgram: { select: { id: true, name: true } } } },
      },
    });
  }

  findHighlightedWorkOrder() {
    return this.prisma.workOrder.findMany({
      where: { isHighlighted: true, deletedAt: null },
      orderBy: { basicStartDate: 'desc' },
      select: {
        id: true,
        orderNo: true,
        description: true,
        basicStartDate: true,
        lifecycleStage: true,
        equipment: { select: { tagNumber: true, service: true } },
      },
    });
  }

  // Entry Highlight MANUAL (lihat model ManualHighlight) — BEDA dengan 3 sumber di atas:
  // tidak ada flag isHighlighted terpisah, "aktif di daftar Highlight" = status belum
  // selesai/batal. Begitu status jadi COMPLETED/CANCELLED, otomatis hilang dari sini (konsisten
  // dengan perilaku auto-unhighlight CM/PM/WO saat statusnya Done) — record TETAP ADA (tidak
  // dihapus), hanya difilter di sini.
  findHighlightedManual() {
    return this.prisma.manualHighlight.findMany({
      where: { deletedAt: null, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        date: true,
        status: true,
        equipment: { select: { tagNumber: true, service: true } },
      },
    });
  }
}

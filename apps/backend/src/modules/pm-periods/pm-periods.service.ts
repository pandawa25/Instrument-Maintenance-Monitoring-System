import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PmPeriodsRepository } from './pm-periods.repository';
import { CreatePmPeriodDto } from './dto/create-pm-period.dto';
import { UpdatePmPeriodDto } from './dto/update-pm-period.dto';
import { PmProgramsService } from '../pm-programs/pm-programs.service';

type DerivedPeriodStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';

// `resolved` = completed + cancelled — eksekusi yang CANCELLED dianggap "tidak ada lagi
// pekerjaan tersisa" untuk keperluan status periode (bukan kegagalan jadwal), tapi TETAP
// dihitung terpisah dari `completed` di response (completedEquipment) supaya angka
// "X/Y equipment selesai" di UI tidak menghitung yang dibatalkan sebagai "selesai".
function deriveStatus(plannedDate: Date, total: number, resolved: number): DerivedPeriodStatus {
  if (total > 0 && resolved === total) return 'COMPLETED';
  const isPastDue = plannedDate.getTime() < new Date().setHours(0, 0, 0, 0);
  if (isPastDue) return 'OVERDUE';
  if (resolved > 0) return 'IN_PROGRESS';
  return 'SCHEDULED';
}

@Injectable()
export class PmPeriodsService {
  constructor(
    private readonly repository: PmPeriodsRepository,
    private readonly programsService: PmProgramsService,
  ) {}

  async findAllForProgram(pmProgramId: string) {
    await this.programsService.findOne(pmProgramId); // 404 kalau program tidak ada

    const periods = await this.repository.findManyByProgram(pmProgramId);
    return periods.map((period: any) => {
      const total = period.executions.length;
      const completed = period.executions.filter((e: any) => e.status === 'COMPLETED').length;
      const cancelled = period.executions.filter((e: any) => e.status === 'CANCELLED').length;
      return {
        id: period.id,
        periodNumber: period.periodNumber,
        plannedDate: period.plannedDate,
        remarks: period.remarks,
        totalEquipment: total,
        completedEquipment: completed,
        cancelledEquipment: cancelled,
        status: deriveStatus(period.plannedDate, total, completed + cancelled),
        createdAt: period.createdAt,
      };
    });
  }

  async findOne(id: string) {
    const period = await this.repository.findById(id);
    if (!period) {
      throw new NotFoundException('Periode PM tidak ditemukan');
    }

    const total = period.executions.length;
    const completed = period.executions.filter((e: any) => e.status === 'COMPLETED').length;
    const cancelled = period.executions.filter((e: any) => e.status === 'CANCELLED').length;

    return {
      id: period.id,
      pmProgramId: period.pmProgramId,
      periodNumber: period.periodNumber,
      plannedDate: period.plannedDate,
      remarks: period.remarks,
      totalEquipment: total,
      completedEquipment: completed,
      cancelledEquipment: cancelled,
      status: deriveStatus(period.plannedDate, total, completed + cancelled),
      executions: period.executions.map((e: any) => ({
        id: e.id,
        equipment: e.equipment,
        executionDate: e.executionDate,
        result: e.result,
        findings: e.findings,
        actionTaken: e.actionTaken,
        vendorPersonnel: e.vendorPersonnel,
        remarks: e.remarks,
        status: e.status,
        isHighlighted: e.isHighlighted,
        checklistResults: e.checklistResults.map((c: any) => ({
          id: c.id,
          activityTypeName: c.activityTypeName,
          description: c.description,
          result: c.result,
          notes: c.notes,
          sortOrder: c.sortOrder,
        })),
      })),
      createdAt: period.createdAt,
    };
  }

  async createPeriod(pmProgramId: string, dto: CreatePmPeriodDto) {
    // findOne PmProgramsService melempar 404 kalau program tidak ada, sekaligus
    // memberi daftar equipment & checklist item TERKINI program itu (snapshot dibuat dari sini).
    const program = await this.programsService.findOne(pmProgramId);

    // Nomor boleh diisi manual (mis. melanjutkan penomoran dari data lama / melompati nomor);
    // kalau kosong, otomatis nomor terbesar + 1.
    const periodNumber =
      dto.periodNumber ?? (await this.repository.getNextPeriodNumber(pmProgramId));
    if (dto.periodNumber !== undefined) {
      await this.assertPeriodNumberAvailable(pmProgramId, periodNumber);
    }

    const checklistTemplate = program.checklistItems.map((item: any) => ({
      activityTypeName: item.activityType.name,
      description: item.description,
      sortOrder: item.sortOrder,
    }));

    // FULL (default, perilaku lama): equipment Periode SELALU = equipment Program saat ini,
    // dto.equipmentIds (kalau terlanjur dikirim) diabaikan sama sekali.
    // PER_PERIOD: equipment Program adalah pool master — Periode ini WAJIB kirim subset-nya
    // sendiri, divalidasi harus bagian dari pool (lihat resolvePerPeriodEquipmentIds).
    const equipmentIds =
      program.equipmentScopeMode === 'PER_PERIOD'
        ? this.resolvePerPeriodEquipmentIds(program, dto.equipmentIds)
        : program.equipment.map((e: any) => e.id);

    const created = await this.repository.createWithExecutions(
      pmProgramId,
      periodNumber,
      dto.plannedDate,
      dto.remarks,
      equipmentIds,
      checklistTemplate,
    );

    return this.findOne(created!.id);
  }

  // Validasi khusus mode PER_PERIOD: equipmentIds wajib dikirim & setiap ID-nya harus
  // benar-benar bagian dari pool equipment Program (pm_program_equipment) — Periode PER_PERIOD
  // tidak boleh mencakup equipment di luar pool, supaya scope tetap konsisten dengan Program.
  private resolvePerPeriodEquipmentIds(program: any, equipmentIds: string[] | undefined): string[] {
    if (!equipmentIds || equipmentIds.length === 0) {
      throw new BadRequestException(
        'Program ini bermode equipmentScopeMode=PER_PERIOD — equipmentIds wajib diisi saat membuat Periode',
      );
    }

    const poolIds = new Set(program.equipment.map((e: any) => e.id));
    const invalidIds = equipmentIds.filter((id) => !poolIds.has(id));
    if (invalidIds.length) {
      throw new BadRequestException(
        `Equipment berikut bukan bagian dari pool Program ini: ${invalidIds.join(', ')}`,
      );
    }

    return equipmentIds;
  }

  async getNextPeriodNumber(pmProgramId: string) {
    await this.programsService.findOne(pmProgramId); // 404 kalau program tidak ada
    return { nextPeriodNumber: await this.repository.getNextPeriodNumber(pmProgramId) };
  }

  async update(id: string, dto: UpdatePmPeriodDto) {
    const existing = await this.findOne(id);

    // Hanya cek bentrok kalau nomor benar-benar berubah (PATCH yang ikut mengirim nomor lama tetap valid).
    if (dto.periodNumber !== undefined && dto.periodNumber !== existing.periodNumber) {
      await this.assertPeriodNumberAvailable(existing.pmProgramId, dto.periodNumber, id);
    }

    await this.repository.update(id, dto);
    return this.findOne(id);
  }

  private async assertPeriodNumberAvailable(pmProgramId: string, periodNumber: number, excludeId?: string) {
    const holder = await this.repository.findByNumber(pmProgramId, periodNumber);
    if (!holder || holder.id === excludeId) return;

    throw new ConflictException(`Nomor periode ${periodNumber} sudah dipakai periode lain pada program ini`);
  }

  async remove(id: string) {
    await this.findOne(id);

    const completedCount = await this.repository.countCompletedExecutions(id);
    if (completedCount > 0) {
      throw new ConflictException(
        `Periode ini sudah memiliki ${completedCount} eksekusi selesai — tidak bisa dihapus untuk menjaga histori`,
      );
    }

    await this.repository.softDelete(id);
    return { id, deleted: true };
  }
}

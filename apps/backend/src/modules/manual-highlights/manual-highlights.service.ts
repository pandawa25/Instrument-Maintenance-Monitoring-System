import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ManualHighlightsRepository } from './manual-highlights.repository';
import { CreateManualHighlightDto } from './dto/create-manual-highlight.dto';
import { UpdateManualHighlightDto } from './dto/update-manual-highlight.dto';
import { EquipmentService } from '../equipment/equipment.service';

@Injectable()
export class ManualHighlightsService {
  constructor(
    private readonly repository: ManualHighlightsRepository,
    private readonly equipmentService: EquipmentService,
  ) {}

  private async validateEquipment(equipmentId?: string) {
    if (!equipmentId) return;
    try {
      await this.equipmentService.findOne(equipmentId);
    } catch {
      throw new BadRequestException(`Equipment dengan id '${equipmentId}' tidak ditemukan`);
    }
  }

  async findOne(id: string) {
    const item = await this.repository.findById(id);
    if (!item) {
      throw new NotFoundException('Highlight manual tidak ditemukan');
    }
    return item;
  }

  async create(dto: CreateManualHighlightDto, createdById: string) {
    await this.validateEquipment(dto.equipmentId);
    return this.repository.create(dto, createdById);
  }

  async update(id: string, dto: UpdateManualHighlightDto) {
    await this.findOne(id); // memastikan ada & belum dihapus
    await this.validateEquipment(dto.equipmentId);
    return this.repository.update(id, dto);
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.repository.softDelete(id);
    return { id, deleted: true };
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateManualHighlightDto } from './dto/create-manual-highlight.dto';
import { UpdateManualHighlightDto } from './dto/update-manual-highlight.dto';

const DETAIL_SELECT = {
  id: true,
  title: true,
  description: true,
  date: true,
  status: true,
  equipmentId: true,
  equipment: { select: { id: true, tagNumber: true, service: true } },
  createdById: true,
  createdBy: { select: { id: true, fullName: true } },
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class ManualHighlightsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.manualHighlight.findFirst({
      where: { id, deletedAt: null },
      select: DETAIL_SELECT,
    });
  }

  create(dto: CreateManualHighlightDto, createdById: string) {
    return this.prisma.manualHighlight.create({
      data: {
        title: dto.title,
        description: dto.description,
        date: dto.date,
        equipmentId: dto.equipmentId,
        createdById,
      },
      select: DETAIL_SELECT,
    });
  }

  update(id: string, dto: UpdateManualHighlightDto) {
    return this.prisma.manualHighlight.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        date: dto.date,
        status: dto.status,
        equipmentId: dto.equipmentId,
      },
      select: DETAIL_SELECT,
    });
  }

  softDelete(id: string) {
    return this.prisma.manualHighlight.update({ where: { id }, data: { deletedAt: new Date() } });
  }
}

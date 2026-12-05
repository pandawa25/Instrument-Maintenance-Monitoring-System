import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ManualHighlightsService } from './manual-highlights.service';

const ITEM = {
  id: 'mh-1',
  title: 'Perbaikan panel listrik',
  description: null,
  date: null,
  status: 'OPEN',
  equipmentId: null,
  equipment: null,
  createdById: 'u-1',
  createdBy: { id: 'u-1', fullName: 'Teknisi A' },
  createdAt: new Date('2026-12-01'),
  updatedAt: new Date('2026-12-01'),
};

function build() {
  const repository = {
    findById: jest.fn().mockResolvedValue(ITEM),
    create: jest.fn().mockResolvedValue(ITEM),
    update: jest.fn().mockResolvedValue(ITEM),
    softDelete: jest.fn().mockResolvedValue(undefined),
  };
  const equipmentService = {
    findOne: jest.fn().mockResolvedValue({ id: 'eq-1' }),
  };
  const service = new ManualHighlightsService(repository as any, equipmentService as any);
  return { service, repository, equipmentService };
}

describe('ManualHighlightsService', () => {
  describe('create', () => {
    it('membuat entry tanpa equipmentId — tidak perlu validasi apapun', async () => {
      const { service, repository, equipmentService } = build();

      await service.create({ title: 'Perbaikan panel listrik' }, 'u-1');

      expect(equipmentService.findOne).not.toHaveBeenCalled();
      expect(repository.create).toHaveBeenCalledWith({ title: 'Perbaikan panel listrik' }, 'u-1');
    });

    it('membuat entry dengan equipmentId valid', async () => {
      const { service, equipmentService } = build();

      await service.create({ title: 'Perbaikan panel listrik', equipmentId: 'eq-1' }, 'u-1');

      expect(equipmentService.findOne).toHaveBeenCalledWith('eq-1');
    });

    it('menolak kalau equipmentId tidak ditemukan', async () => {
      const { service, equipmentService } = build();
      equipmentService.findOne.mockRejectedValue(new Error('not found'));

      await expect(
        service.create({ title: 'Perbaikan panel listrik', equipmentId: 'eq-x' }, 'u-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('menolak kalau entry tidak ditemukan', async () => {
      const { service, repository } = build();
      repository.findById.mockResolvedValue(null);

      await expect(service.update('mh-x', { status: 'COMPLETED' as any })).rejects.toThrow(NotFoundException);
    });

    it('mengizinkan ubah status jadi COMPLETED', async () => {
      const { service, repository } = build();

      await service.update('mh-1', { status: 'COMPLETED' as any });

      expect(repository.update).toHaveBeenCalledWith('mh-1', { status: 'COMPLETED' });
    });
  });

  describe('remove', () => {
    it('menolak kalau entry tidak ditemukan', async () => {
      const { service, repository } = build();
      repository.findById.mockResolvedValue(null);

      await expect(service.remove('mh-x')).rejects.toThrow(NotFoundException);
    });

    it('soft delete entry yang ada', async () => {
      const { service, repository } = build();

      const result = await service.remove('mh-1');

      expect(repository.softDelete).toHaveBeenCalledWith('mh-1');
      expect(result).toEqual({ id: 'mh-1', deleted: true });
    });
  });
});

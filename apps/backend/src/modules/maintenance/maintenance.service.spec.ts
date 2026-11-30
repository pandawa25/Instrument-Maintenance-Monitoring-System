import { BadRequestException } from '@nestjs/common';
import { MaintenanceService } from './maintenance.service';

const CM_ID = 'cm-1';

function build(currentStatus: string) {
  const repository = {
    findById: jest.fn().mockResolvedValue({
      id: CM_ID,
      status: currentStatus,
      materials: [],
      additionalTechnicians: [],
    }),
    setHighlighted: jest.fn().mockResolvedValue(undefined),
  };
  const service = new MaintenanceService(repository as any, {} as any, {} as any, {} as any, {} as any);
  return { service, repository };
}

describe('MaintenanceService.setHighlighted — fitur Highlight Pekerjaan', () => {
  it.each(['OPEN', 'IN_PROGRESS', 'WAITING_MATERIAL'])(
    'menandai (true) CM berstatus %s: diizinkan',
    async (status) => {
      const { service, repository } = build(status);

      await service.setHighlighted(CM_ID, true);

      expect(repository.setHighlighted).toHaveBeenCalledWith(CM_ID, true);
    },
  );

  it.each(['COMPLETED', 'CANCELLED'])('menandai (true) CM berstatus %s: ditolak', async (status) => {
    const { service, repository } = build(status);

    await expect(service.setHighlighted(CM_ID, true)).rejects.toThrow(BadRequestException);
    expect(repository.setHighlighted).not.toHaveBeenCalled();
  });

  it.each(['OPEN', 'COMPLETED', 'CANCELLED'])('membatalkan tanda (false) selalu diizinkan — status %s', async (status) => {
    const { service, repository } = build(status);

    await service.setHighlighted(CM_ID, false);

    expect(repository.setHighlighted).toHaveBeenCalledWith(CM_ID, false);
  });
});

describe('MaintenanceService.update — needsReview (fitur "Perlu Review", 30 Nov 2026)', () => {
  function buildForUpdate(currentRow: Record<string, unknown>) {
    const repository = {
      findById: jest.fn().mockResolvedValue({
        id: CM_ID,
        status: 'OPEN',
        materials: [],
        additionalTechnicians: [],
        ...currentRow,
      }),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const equipmentService = { findOne: jest.fn().mockResolvedValue({ id: 'eq-1', area: { id: 'area-1' } }) };
    const usersService = { findOne: jest.fn().mockResolvedValue({ id: 'tech-1' }) };
    const service = new MaintenanceService(repository as any, equipmentService as any, usersService as any, {} as any, {} as any);
    return { service, repository };
  }

  it('record hasil Import ESPK yang belum lengkap (equipment/technician null) -> needsReview tetap true kalau dto tidak melengkapi', async () => {
    const { service, repository } = buildForUpdate({ equipment: null, technician: { id: 'tech-1' }, failureCategory: 'INSTRUMENT' });

    await service.update(CM_ID, { remarks: 'update remarks saja' }, 'actor-1');

    expect(repository.update).toHaveBeenCalledWith(CM_ID, expect.anything(), 'actor-1', 'OPEN', undefined, true);
  });

  it('melengkapi field terakhir yang kurang (equipmentId) -> needsReview jadi false', async () => {
    const { service, repository } = buildForUpdate({ equipment: null, technician: { id: 'tech-1' }, failureCategory: 'INSTRUMENT' });

    await service.update(CM_ID, { equipmentId: 'eq-1' }, 'actor-1');

    expect(repository.update).toHaveBeenCalledWith(CM_ID, expect.anything(), 'actor-1', 'OPEN', 'area-1', false);
  });

  it('record normal yang sudah lengkap -> needsReview tetap false', async () => {
    const { service, repository } = buildForUpdate({
      equipment: { id: 'eq-1' },
      technician: { id: 'tech-1' },
      failureCategory: 'INSTRUMENT',
    });

    await service.update(CM_ID, { remarks: 'edit biasa' }, 'actor-1');

    expect(repository.update).toHaveBeenCalledWith(CM_ID, expect.anything(), 'actor-1', 'OPEN', undefined, false);
  });
});

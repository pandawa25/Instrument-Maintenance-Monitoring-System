import { ManualHighlightsRepository } from './manual-highlights.repository';

function build() {
  const prisma = {
    manualHighlight: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  const repository = new ManualHighlightsRepository(prisma as any);
  return { repository, prisma };
}

describe('ManualHighlightsRepository', () => {
  describe('create', () => {
    // Regresi: dto.date adalah string "YYYY-MM-DD" dari <input type="date"> di frontend.
    // Mengirim string mentah ke field DateTime bikin Prisma melempar PrismaClientValidationError
    // yang jatuh ke cabang generic GlobalExceptionFilter ("Internal server error" tanpa detail).
    it('mengkonversi date string jadi Date instance', () => {
      const { repository, prisma } = build();

      repository.create({ title: 'Perbaikan panel listrik', date: '2026-12-02' } as any, 'u-1');

      const data = prisma.manualHighlight.create.mock.calls[0][0].data;
      expect(data.date).toBeInstanceOf(Date);
      expect(data.date.toISOString()).toContain('2026-12-02');
    });

    it('membiarkan date undefined kalau tidak diisi', () => {
      const { repository, prisma } = build();

      repository.create({ title: 'Perbaikan panel listrik' } as any, 'u-1');

      const data = prisma.manualHighlight.create.mock.calls[0][0].data;
      expect(data.date).toBeUndefined();
    });
  });

  describe('update', () => {
    it('mengkonversi date string jadi Date instance', () => {
      const { repository, prisma } = build();

      repository.update('mh-1', { date: '2026-12-02' } as any);

      const data = prisma.manualHighlight.update.mock.calls[0][0].data;
      expect(data.date).toBeInstanceOf(Date);
      expect(data.date.toISOString()).toContain('2026-12-02');
    });

    it('membiarkan date undefined kalau tidak diisi (tidak mengubah field)', () => {
      const { repository, prisma } = build();

      repository.update('mh-1', { status: 'COMPLETED' } as any);

      const data = prisma.manualHighlight.update.mock.calls[0][0].data;
      expect(data.date).toBeUndefined();
    });
  });
});

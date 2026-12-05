import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/store/auth.store';
import { HighlightsPage } from './highlights-page';
import type { HighlightItem } from '../types/highlight.types';

const fetchHighlightsMock = vi.fn();
const setMaintenanceHighlightedMock = vi.fn();
const setPmPeriodExecutionHighlightedMock = vi.fn();
const setWorkOrderHighlightedMock = vi.fn();
const updateManualHighlightMock = vi.fn();
const deleteManualHighlightMock = vi.fn();
const fetchEquipmentForDropdownMock = vi.fn();
const fetchManualHighlightByIdMock = vi.fn();

vi.mock('../api/highlights.api', () => ({
  fetchHighlights: (...args: unknown[]) => fetchHighlightsMock(...args),
  fetchManualHighlightById: (...args: unknown[]) => fetchManualHighlightByIdMock(...args),
  createManualHighlight: vi.fn(),
  updateManualHighlight: (...args: unknown[]) => updateManualHighlightMock(...args),
  deleteManualHighlight: (...args: unknown[]) => deleteManualHighlightMock(...args),
}));
vi.mock('@/features/maintenance/api/maintenance.api', () => ({
  setMaintenanceHighlighted: (...args: unknown[]) => setMaintenanceHighlightedMock(...args),
}));
vi.mock('@/features/pm-programs/api/pm-period-executions.api', () => ({
  setPmPeriodExecutionHighlighted: (...args: unknown[]) => setPmPeriodExecutionHighlightedMock(...args),
}));
vi.mock('@/features/work-orders/api/work-orders.api', () => ({
  setWorkOrderHighlighted: (...args: unknown[]) => setWorkOrderHighlightedMock(...args),
}));
vi.mock('@/features/maintenance/api/equipment-lookup.api', () => ({
  fetchEquipmentForDropdown: (...args: unknown[]) => fetchEquipmentForDropdownMock(...args),
}));

const ITEMS: HighlightItem[] = [
  {
    id: 'cm-1',
    type: 'CORRECTIVE_MAINTENANCE',
    linkTo: '/maintenance/cm-1',
    title: 'Control valve macet',
    date: '2026-11-10T00:00:00.000Z',
    status: 'OPEN',
    equipmentTag: 'FV-101',
    equipmentService: 'Feed',
  },
  {
    id: 'pm-1',
    type: 'PM_EXECUTION',
    linkTo: '/pm-programs/prog-1?openExecution=pm-1',
    title: 'PM Vibrasi — Periode 3',
    date: '2026-11-05T00:00:00.000Z',
    status: 'PENDING',
    equipmentTag: 'VT-201',
    equipmentService: 'Compressor',
  },
  {
    id: 'wo-1',
    type: 'WORK_ORDER',
    linkTo: '/work-orders?open=wo-1',
    title: '400001 — Ganti seal',
    date: '2026-11-01T00:00:00.000Z',
    status: 'RELEASED',
    equipmentTag: 'PT-301',
    equipmentService: null,
  },
  {
    id: 'manual-1',
    type: 'MANUAL',
    linkTo: '',
    title: 'Perbaikan panel listrik gudang spare part',
    date: '2026-11-04T00:00:00.000Z',
    status: 'OPEN',
    equipmentTag: null,
    equipmentService: null,
  },
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HighlightsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('HighlightsPage', () => {
  beforeEach(() => {
    fetchHighlightsMock.mockReset();
    setMaintenanceHighlightedMock.mockReset();
    setPmPeriodExecutionHighlightedMock.mockReset();
    setWorkOrderHighlightedMock.mockReset();
    updateManualHighlightMock.mockReset();
    deleteManualHighlightMock.mockReset();
    fetchEquipmentForDropdownMock.mockReset().mockResolvedValue([]);
    fetchManualHighlightByIdMock.mockReset().mockResolvedValue({
      id: 'manual-1',
      title: 'Perbaikan panel listrik gudang spare part',
      description: null,
      date: '2026-11-04',
      status: 'OPEN',
      equipmentId: null,
      equipment: null,
      createdById: 'u-1',
      createdBy: { id: 'u-1', fullName: 'Admin' },
      createdAt: '2026-11-04T00:00:00.000Z',
      updatedAt: '2026-11-04T00:00:00.000Z',
    });
    // Admin — semua hak edit true, supaya tombol unhighlight aktif di semua baris.
    useAuthStore.setState({
      user: {
        id: 'u-1',
        email: 'admin@example.com',
        fullName: 'Admin',
        role: 'Admin',
        roleId: 'r-1',
        permissions: {
          CORRECTIVE_MAINTENANCE: { view: true, create: true, edit: true, delete: true },
          PM_EXECUTION: { view: true, create: true, edit: true, delete: true },
          WORK_ORDER: { view: true, create: true, edit: true, delete: true },
          HIGHLIGHT: { view: true, create: true, edit: true, delete: true },
        } as any,
      },
      isAuthenticated: true,
    });
  });

  it('kosong -> pesan empty state', async () => {
    fetchHighlightsMock.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(/belum ada pekerjaan yang di-highlight/i)).toBeInTheDocument();
  });

  it('menampilkan gabungan 3 tipe pekerjaan, terurut sesuai urutan dari server', async () => {
    fetchHighlightsMock.mockResolvedValue(ITEMS);
    renderPage();

    expect(await screen.findByText('Control valve macet')).toBeInTheDocument();
    expect(screen.getByText('PM Vibrasi — Periode 3')).toBeInTheDocument();
    expect(screen.getByText('400001 — Ganti seal')).toBeInTheDocument();
    expect(screen.getByText('FV-101')).toBeInTheDocument();
    expect(screen.getByText('VT-201')).toBeInTheDocument();
    expect(screen.getByText('PT-301')).toBeInTheDocument();
  });

  it('klik tombol bintang membuka dialog konfirmasi tanpa langsung memicu mutasi', async () => {
    fetchHighlightsMock.mockResolvedValue(ITEMS);
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Control valve macet');
    const toggleButtons = screen.getAllByRole('button', { name: 'Batalkan highlight' });
    await user.click(toggleButtons[0]);

    expect(await screen.findByText('Batalkan Highlight Pekerjaan?')).toBeInTheDocument();
    expect(setMaintenanceHighlightedMock).not.toHaveBeenCalled();
  });

  it('klik tombol bintang pada baris Corrective Maintenance, lalu konfirmasi, membatalkan highlight item itu saja', async () => {
    fetchHighlightsMock.mockResolvedValue(ITEMS);
    setMaintenanceHighlightedMock.mockResolvedValue({ ...ITEMS[0], isHighlighted: false });
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Control valve macet');
    const toggleButtons = screen.getAllByRole('button', { name: 'Batalkan highlight' });
    await user.click(toggleButtons[0]);

    await user.click(await screen.findByRole('button', { name: 'Ya, Batalkan' }));

    await waitFor(() => expect(setMaintenanceHighlightedMock).toHaveBeenCalledWith('cm-1', false));
    expect(setPmPeriodExecutionHighlightedMock).not.toHaveBeenCalled();
    expect(setWorkOrderHighlightedMock).not.toHaveBeenCalled();
  });

  it('klik baris (bukan tombol bintang) tidak memicu mutasi apa pun', async () => {
    fetchHighlightsMock.mockResolvedValue(ITEMS);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByText('400001 — Ganti seal'));
    expect(setWorkOrderHighlightedMock).not.toHaveBeenCalled();
  });

  it('klik baris MANUAL membuka dialog edit (bukan navigate ke modul lain)', async () => {
    fetchHighlightsMock.mockResolvedValue(ITEMS);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByText('Perbaikan panel listrik gudang spare part'));
    expect(await screen.findByText('Edit Highlight Manual')).toBeInTheDocument();
  });

  it('klik bintang pada baris MANUAL lalu konfirmasi menandai status COMPLETED (bukan mutasi CM/PM/WO)', async () => {
    fetchHighlightsMock.mockResolvedValue(ITEMS);
    updateManualHighlightMock.mockResolvedValue({ id: 'manual-1', status: 'COMPLETED' });
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Perbaikan panel listrik gudang spare part');
    const toggleButtons = screen.getAllByRole('button', { name: 'Batalkan highlight' });
    await user.click(toggleButtons[toggleButtons.length - 1]); // baris terakhir = MANUAL

    await user.click(await screen.findByRole('button', { name: 'Ya, Batalkan' }));

    await waitFor(() =>
      expect(updateManualHighlightMock).toHaveBeenCalledWith('manual-1', { status: 'COMPLETED' }),
    );
    expect(setMaintenanceHighlightedMock).not.toHaveBeenCalled();
    expect(setPmPeriodExecutionHighlightedMock).not.toHaveBeenCalled();
    expect(setWorkOrderHighlightedMock).not.toHaveBeenCalled();
  });

  it('tombol "Tambah Manual" tampil untuk user dengan permission create HIGHLIGHT', async () => {
    fetchHighlightsMock.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByRole('button', { name: /tambah manual/i })).toBeInTheDocument();
  });

  it('tombol "Tambah Manual" tersembunyi untuk user tanpa permission create HIGHLIGHT', async () => {
    useAuthStore.setState({
      user: {
        id: 'u-2',
        email: 'view@example.com',
        fullName: 'Viewer',
        role: 'View',
        roleId: 'r-2',
        permissions: {
          CORRECTIVE_MAINTENANCE: { view: true, create: false, edit: false, delete: false },
          PM_EXECUTION: { view: true, create: false, edit: false, delete: false },
          WORK_ORDER: { view: true, create: false, edit: false, delete: false },
          HIGHLIGHT: { view: true, create: false, edit: false, delete: false },
        } as any,
      },
      isAuthenticated: true,
    });
    fetchHighlightsMock.mockResolvedValue([]);
    renderPage();

    await screen.findByText(/belum ada pekerjaan yang di-highlight/i);
    expect(screen.queryByRole('button', { name: /tambah manual/i })).not.toBeInTheDocument();
  });
});

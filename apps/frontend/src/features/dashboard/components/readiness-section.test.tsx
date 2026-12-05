import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ReadinessSection } from './readiness-section';
import type { DashboardReadiness } from '../types/dashboard.types';

const READINESS: DashboardReadiness = {
  summary: { totalEquipment: 10, readinessPercent: 70, ready: 7, maintenanceRequired: 1, degraded: 1, down: 1, standby: 0 },
  byCriticality: [
    { criticality: 'HIGH', readinessPercent: 50, ready: 1, maintenanceRequired: 0, degraded: 0, down: 1, standby: 0 },
    { criticality: 'MEDIUM', readinessPercent: 100, ready: 6, maintenanceRequired: 0, degraded: 0, down: 0, standby: 0 },
    { criticality: 'LOW', readinessPercent: null, ready: 0, maintenanceRequired: 0, degraded: 0, down: 0, standby: 0 },
  ],
  byArea: [{ areaCode: 'AREA-A', areaName: 'Area A', readinessPercent: 50, ready: 1, maintenanceRequired: 0, degraded: 0, down: 1, standby: 0 }],
  items: [
    {
      equipmentId: 'eq-down',
      tagNumber: 'PT-001',
      service: 'Pressure Transmitter',
      areaCode: 'AREA-A',
      areaName: 'Area A',
      criticality: 'HIGH',
      status: 'OUT_OF_SERVICE',
      conditionStatus: 'GOOD',
      category: 'DOWN',
      reason: 'Out of Service',
    },
    {
      equipmentId: 'eq-mr',
      tagNumber: 'TT-002',
      service: 'Temperature Transmitter',
      areaCode: 'AREA-A',
      areaName: 'Area A',
      criticality: 'MEDIUM',
      status: 'ACTIVE',
      conditionStatus: 'MAINTENANCE_REQUIRED',
      category: 'MAINTENANCE_REQUIRED',
      reason: 'Maintenance Required: Indikasi korosi housing',
    },
  ],
};

const useDashboardReadinessMock = vi.fn();
vi.mock('../hooks/use-dashboard', () => ({
  useDashboardReadiness: () => useDashboardReadinessMock(),
}));

function renderSection() {
  return render(
    <MemoryRouter>
      <ReadinessSection />
    </MemoryRouter>,
  );
}

describe('ReadinessSection', () => {
  it('menampilkan Readiness % dan breakdown kategori dari summary', () => {
    useDashboardReadinessMock.mockReturnValue({ data: READINESS, isLoading: false });
    renderSection();

    expect(screen.getByText('70%')).toBeInTheDocument();
    expect(screen.getAllByText('Readiness').length).toBeGreaterThan(0);
    expect(screen.getByText('Maintenance Required')).toBeInTheDocument();
  });

  it('menampilkan drill-down instrument yang belum Ready, lengkap dengan alasan', () => {
    useDashboardReadinessMock.mockReturnValue({ data: READINESS, isLoading: false });
    renderSection();

    expect(screen.getByText(/PT-001/)).toBeInTheDocument();
    expect(screen.getByText('Out of Service')).toBeInTheDocument();
    expect(screen.getByText('Maintenance Required: Indikasi korosi housing')).toBeInTheDocument();
  });

  it('pencarian memfilter drill-down by tag number', async () => {
    useDashboardReadinessMock.mockReturnValue({ data: READINESS, isLoading: false });
    renderSection();

    await userEvent.type(screen.getByPlaceholderText('Cari Tag Number...'), 'TT-002');

    expect(screen.queryByText(/PT-001/)).not.toBeInTheDocument();
    expect(screen.getByText(/TT-002/)).toBeInTheDocument();
  });

  it('byCriticality tetap menampilkan LOW walau readinessPercent null', () => {
    useDashboardReadinessMock.mockReturnValue({ data: READINESS, isLoading: false });
    renderSection();

    const rows = screen.getAllByRole('row');
    const lowRow = rows.find((r) => r.textContent?.includes('LOW'));
    expect(lowRow?.textContent).toContain('—');
  });

  it('state kosong: semua Ready -> pesan "tidak ada yang perlu perhatian"', () => {
    useDashboardReadinessMock.mockReturnValue({
      data: { ...READINESS, items: [] },
      isLoading: false,
    });
    renderSection();

    expect(screen.getByText(/tidak ada yang perlu perhatian/i)).toBeInTheDocument();
  });
});

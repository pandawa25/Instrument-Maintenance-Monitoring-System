import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ReadinessSection } from './readiness-section';
import type { DashboardReadiness } from '../types/dashboard.types';

const READINESS: DashboardReadiness = {
  summary: { totalEquipment: 10, readinessPercent: 70, ready: 7, maintenanceRequired: 1, degraded: 1, down: 1, standby: 0 },
  byArea: [{ areaCode: 'AREA-A', areaName: 'Area A', readinessPercent: 50, ready: 1, maintenanceRequired: 0, degraded: 0, down: 1, standby: 0 }],
  byInstrumentType: [
    { code: 'FT', name: 'Flow Transmitter', readinessPercent: 90, ready: 9, maintenanceRequired: 1, degraded: 0, down: 0, standby: 0 },
    { code: 'LT', name: 'Level Transmitter', readinessPercent: 100, ready: 5, maintenanceRequired: 0, degraded: 0, down: 0, standby: 0 },
  ],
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

  it('menampilkan section Readiness by Area dan Readiness by Equipment (Instrument Type)', () => {
    useDashboardReadinessMock.mockReturnValue({ data: READINESS, isLoading: false });
    renderSection();

    expect(screen.getByText('Readiness by Area')).toBeInTheDocument();
    expect(screen.getByText('Readiness by Equipment (Instrument Type)')).toBeInTheDocument();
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

import { cn } from '@/lib/utils';
import type { EquipmentStatus, EquipmentStatusCounts } from '../types/equipment.types';

// Pola sama persis dengan MaintenanceStatusTabs (lihat
// src/features/maintenance/components/maintenance-status-tabs.tsx) — dibuat terpisah per
// modul (bukan satu komponen generic) karena union type status tiap modul beda (di sini
// EquipmentStatus, bukan MaintenanceStatus), supaya tetap strongly-typed tanpa generic
// yang berlebihan untuk MVP.
//
// Menggantikan dropdown <Select> Status yang sebelumnya ada di baris filter Equipment List
// Page — supaya konsisten dengan Maintenance & Work Order yang sudah lebih dulu pakai pola
// tab/chip + counter yang bisa diklik langsung (bukan dropdown terpisah dari KPI card di
// atasnya). Chip ini TIDAK menggantikan EquipmentSummaryCards (KPI ringkasan) — dua-duanya
// tetap dipertahankan sama seperti pola Maintenance (summary card read-only, tab di bawahnya
// yang jadi filter aktif).
const TABS: { value: EquipmentStatus | ''; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'STANDBY', label: 'Standby' },
  { value: 'OUT_OF_SERVICE', label: 'Out Of Service' },
];

interface Props {
  value: EquipmentStatus | '';
  counts: EquipmentStatusCounts | undefined;
  onChange: (value: EquipmentStatus | '') => void;
}

export function EquipmentStatusTabs({ value, counts, onChange }: Props) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-border px-2">
      {TABS.map((tab) => {
        const count = counts?.[tab.value || 'ALL'] ?? 0;
        const active = value === tab.value;
        return (
          <button
            key={tab.value || 'ALL'}
            type="button"
            onClick={() => onChange(tab.value)}
            className={cn(
              'flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
              active ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text',
            )}
          >
            {tab.label}
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                active ? 'bg-primary text-white' : 'bg-surface-2 text-text-muted',
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

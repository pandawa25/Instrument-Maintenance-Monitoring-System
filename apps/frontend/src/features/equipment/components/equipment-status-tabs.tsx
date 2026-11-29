import { StatusFilterChips } from '@/components/shared/status-filter-chips';
import type { EquipmentStatus, EquipmentStatusCounts } from '../types/equipment.types';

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
  return <StatusFilterChips tabs={TABS} value={value} counts={counts} onChange={onChange} />;
}

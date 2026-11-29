import { StatusFilterChips } from '@/components/shared/status-filter-chips';
import type { MaintenanceStatus, MaintenanceStatusCounts } from '../types/maintenance.types';

const TABS: { value: MaintenanceStatus | ''; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'WAITING_MATERIAL', label: 'Waiting Material' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

interface Props {
  value: MaintenanceStatus | '';
  counts: MaintenanceStatusCounts | undefined;
  onChange: (value: MaintenanceStatus | '') => void;
}

export function MaintenanceStatusTabs({ value, counts, onChange }: Props) {
  return <StatusFilterChips tabs={TABS} value={value} counts={counts} onChange={onChange} />;
}

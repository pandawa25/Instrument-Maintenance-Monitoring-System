import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { StatusBadge } from '@/components/shared/status-badge';
import { LoadingState } from '@/components/shared/loading-state';
import { EmptyState } from '@/components/shared/empty-state';
import { SortableTh } from '@/components/shared/sortable-th';
import { dataRowProps } from '@/components/shared/data-row';
import type { PmActivityListItem, PmActivitySortableField } from '../types/pm-period.types';

interface Props {
  items: PmActivityListItem[];
  isLoading: boolean;
  sortBy?: PmActivitySortableField;
  sortOrder?: 'asc' | 'desc';
  onSort: (field: PmActivitySortableField) => void;
  onRowClick: (item: PmActivityListItem) => void;
}

export function PmActivityTable({ items, isLoading, sortBy, sortOrder, onSort, onRowClick }: Props) {
  if (isLoading) {
    return <LoadingState />;
  }

  if (items.length === 0) {
    return <EmptyState icon={CalendarClock} message="Belum ada aktivitas PM yang sesuai filter." />;
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border bg-surface-2 text-left text-xs uppercase tracking-wide text-text-muted">
          <SortableTh label="Tgl Rencana" field="plannedDate" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
          <SortableTh label="Tgl Eksekusi" field="executionDate" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
          <th className="min-w-[140px] px-4 py-2.5 font-medium">Tag Number</th>
          <th className="px-4 py-2.5 font-medium">Area</th>
          <th className="px-4 py-2.5 font-medium">PM Program</th>
          <th className="px-4 py-2.5 font-medium">Vendor</th>
          <th className="px-4 py-2.5 font-medium">Teknisi Vendor</th>
          <th className="px-4 py-2.5 font-medium">Hasil</th>
          <th className="px-4 py-2.5 font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} {...dataRowProps(() => onRowClick(item))}>
            <td className="px-4 py-2.5 text-text-muted">
              {new Date(item.pmPeriod.plannedDate).toLocaleDateString('id-ID')}
            </td>
            <td className="px-4 py-2.5 text-text-muted">
              {item.executionDate ? new Date(item.executionDate).toLocaleDateString('id-ID') : '-'}
            </td>
            <td className="min-w-[140px] px-4 py-2.5 font-mono text-xs">
              <Link
                to={`/maintenance-history?equipmentId=${item.equipment.id}`}
                onClick={(e) => e.stopPropagation()}
                className="text-text hover:text-primary hover:underline"
                title={`Lihat history maintenance ${item.equipment.tagNumber}`}
              >
                {item.equipment.tagNumber}
              </Link>
            </td>
            <td className="px-4 py-2.5 text-text-muted">{item.equipment.area.areaCode}</td>
            <td className="px-4 py-2.5 text-text-muted">
              {item.pmProgram.name}
              <span className="block text-xs text-text-muted/70">
                Periode {item.pmPeriod.periodNumber}
              </span>
            </td>
            <td className="px-4 py-2.5 text-text-muted">{item.vendor.name}</td>
            <td className="px-4 py-2.5 text-text-muted">{item.vendorPersonnel ?? '-'}</td>
            <td className="px-4 py-2.5">
              <StatusBadge value={item.result} />
            </td>
            <td className="px-4 py-2.5">
              <StatusBadge value={item.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

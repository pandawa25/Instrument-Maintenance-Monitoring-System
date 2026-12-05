import { Bell, LinkIcon, TriangleAlert, Unlink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '@/components/shared/status-badge';
import { LoadingState } from '@/components/shared/loading-state';
import { EmptyState } from '@/components/shared/empty-state';
import { dataRowProps } from '@/components/shared/data-row';
import { SortableTh } from '@/components/shared/sortable-th';
import type { Notification } from '../types/notification.types';

function fmtDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString('id-ID') : '—';
}

export type NotificationSortableField = 'notifDate';

interface Props {
  rows: Notification[];
  isLoading: boolean;
  onView: (row: Notification) => void;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  onSort: (field: NotificationSortableField) => void;
}

// Kolom status di sini (userStatus/systemStatus/lifecycleStage) MILIK Notification sendiri —
// kolom "Work Order" menampilkan No. Order terkait (kalau sudah ada) TANPA menunjukkan status
// Work Order itu (lihat detail dialog WO untuk status Work Order) supaya tidak tertukar dengan
// status Notification di baris yang sama.
export function NotificationTable({ rows, isLoading, onView, sortBy, sortOrder, onSort }: Props) {
  const navigate = useNavigate();

  if (isLoading) return <LoadingState />;
  if (rows.length === 0) {
    return <EmptyState icon={Bell} message="Belum ada data Notification — import dari export ERP terlebih dahulu." />;
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-text-muted">
          <SortableTh label="Tanggal Notif" field="notifDate" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
          <th className="px-4 py-2.5">No. Notification</th>
          <th className="px-4 py-2.5">Tipe</th>
          <th className="px-4 py-2.5">Deskripsi</th>
          <th className="px-4 py-2.5">Equipment</th>
          <th className="px-4 py-2.5">Work Order</th>
          <th className="px-4 py-2.5">Priority</th>
          <th className="px-4 py-2.5">User Status</th>
          <th className="px-4 py-2.5">Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} {...dataRowProps(() => onView(row))}>
            <td className="px-4 py-2.5 text-text-muted">{fmtDate(row.notifDate)}</td>
            <td className="px-4 py-2.5 font-medium text-text">
              <span className="inline-flex items-center gap-1.5">
                {row.notificationNo}
                {row.isIncomplete && (
                  <TriangleAlert
                    className="h-3.5 w-3.5 shrink-0 text-warning"
                    aria-label="Data belum lengkap"
                  />
                )}
              </span>
            </td>
            <td className="px-4 py-2.5 text-text-muted">{row.notifType ?? '—'}</td>
            <td className="max-w-[220px] truncate px-4 py-2.5" title={row.description ?? undefined}>
              {row.isIncomplete ? (
                <span className="italic text-text-muted" title="Baru dikenal lewat referensi Work Order — belum ter-import dari file Notification ERP">
                  Data belum lengkap
                </span>
              ) : (
                (row.description ?? '—')
              )}
            </td>
            <td className="px-4 py-2.5">
              {row.equipment ? (
                <span className="inline-flex items-center gap-1">
                  <LinkIcon className="h-3 w-3 text-success" />
                  {row.equipment.tagNumber}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-warning">
                  <Unlink className="h-3 w-3" />
                  {row.equipmentTagRaw || 'Belum Terhubung'}
                </span>
              )}
            </td>
            <td className="px-4 py-2.5 text-text-muted">
              {row.workOrders.length > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    className="font-medium text-primary hover:underline"
                    onClick={() => navigate(`/work-orders?open=${row.workOrders[0].id}`)}
                  >
                    {row.workOrders[0].orderNo}
                  </button>
                  {row.workOrders.length > 1 && (
                    <span className="text-xs text-text-muted">(+{row.workOrders.length - 1} lainnya)</span>
                  )}
                </span>
              ) : (
                <span className="italic">Belum ada</span>
              )}
            </td>
            <td className="px-4 py-2.5">
              <StatusBadge value={row.priority} />
            </td>
            <td className="px-4 py-2.5 text-text-muted">{row.userStatus ?? '—'}</td>
            <td className="px-4 py-2.5">
              <StatusBadge value={row.lifecycleStage} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

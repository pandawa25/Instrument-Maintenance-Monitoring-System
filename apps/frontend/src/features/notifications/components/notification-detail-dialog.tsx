import { Bell, LinkIcon, TriangleAlert, Unlink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DetailDialog, type DetailField } from '@/components/shared/detail-dialog';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { useNotificationById } from '../hooks/use-notifications';

interface Props {
  notificationId: string | null;
  onOpenChange: (open: boolean) => void;
}

function fmtDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString('id-ID') : null;
}

// Dialog detail read-only — pola sama WorkOrderDetailDialog (tanpa aksi edit; Notification
// murni data ERP, tidak ada field manual seperti remarks/highlight di Work Order). Daftar
// Work Order terkait ditampilkan di section "Terkait" — kosong itu VALID (notifikasi masih
// tahap proses, belum eskalasi jadi Work Order).
export function NotificationDetailDialog({ notificationId, onOpenChange }: Props) {
  const navigate = useNavigate();
  const { data: notif, isLoading } = useNotificationById(notificationId ?? undefined);

  if (!notificationId) return null;

  const fields: DetailField[] = notif
    ? [
        { section: 'Identitas', label: 'No. Notification', value: notif.notificationNo },
        { section: 'Identitas', label: 'Tipe', value: notif.notifType },
        { section: 'Identitas', label: 'Tanggal Notif', value: fmtDate(notif.notifDate) },
        { section: 'Identitas', label: 'Deskripsi', value: notif.description, fullWidth: true },

        { section: 'Lokasi', label: 'Equipment', value: notif.equipment?.tagNumber ?? notif.equipmentTagRaw },
        {
          section: 'Lokasi',
          label: 'Area',
          value: notif.equipment ? `${notif.equipment.area.areaCode} — ${notif.equipment.area.areaName}` : null,
        },
        { section: 'Lokasi', label: 'Functional Loc.', value: notif.functionalLocation },

        { section: 'Status Notification', label: 'User Status', value: notif.userStatus },
        { section: 'Status Notification', label: 'System Status', value: notif.systemStatus },
        { section: 'Status Notification', label: 'Priority', value: notif.priority },
        { section: 'Status Notification', label: 'Reported By', value: notif.reportedBy },

        {
          section: 'Terkait',
          label: 'Work Order',
          value:
            notif.workOrders.length > 0 ? (
              <ul className="space-y-1">
                {notif.workOrders.map((wo) => (
                  <li key={wo.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      className="font-medium text-primary hover:underline"
                      onClick={() => navigate(`/work-orders?open=${wo.id}`)}
                    >
                      {wo.orderNo}
                    </button>
                    <StatusBadge value={wo.lifecycleStage} />
                  </li>
                ))}
              </ul>
            ) : (
              <span className="italic text-text-muted">Belum ada Work Order (masih tahap proses)</span>
            ),
          fullWidth: true,
        },
      ]
    : [];

  return (
    <DetailDialog
      open={Boolean(notificationId)}
      onOpenChange={onOpenChange}
      title={notif?.notificationNo ?? '...'}
      subtitle={isLoading ? 'Memuat...' : (notif?.description ?? undefined)}
      icon={Bell}
      fields={fields}
      headerContent={
        notif && (
          <div className="space-y-2">
            {notif.isIncomplete && (
              <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-text">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <span>
                  Data belum lengkap — notifikasi ini baru dikenal lewat referensi di file Work Order, belum pernah
                  ter-import dari file Notification ERP sendiri. Deskripsi, status, dan priority akan terisi otomatis
                  setelah file Notification yang memuat nomor ini di-import.
                </span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <StatusBadge value={notif.lifecycleStage} />
              {notif.equipment ? (
                <span className="inline-flex items-center gap-1 text-xs text-success">
                  <LinkIcon className="h-3 w-3" />
                  Terhubung ke equipment
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-warning">
                  <Unlink className="h-3 w-3" /> Belum terhubung
                </span>
              )}
              {notif.equipment && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-xs"
                  onClick={() => navigate(`/equipment/${notif.equipment!.id}`)}
                >
                  Lihat Equipment
                </Button>
              )}
            </div>
          </div>
        )
      }
    />
  );
}

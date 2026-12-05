import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, ClipboardList, Plus, Star, Trash2, Wrench, PenLine } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { HighlightToggleButton } from '@/components/shared/highlight-toggle-button';
import { HighlightConfirmDialog } from '@/components/shared/highlight-confirm-dialog';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { dataRowProps } from '@/components/shared/data-row';
import { getErrorMessage } from '@/lib/axios';
import { notifyHighlightToggled } from '@/lib/highlight-toast';
import { usePermission } from '@/store/auth.store';
import { useHighlights, useUpdateManualHighlight, useDeleteManualHighlight } from '../hooks/use-highlights';
import { useSetMaintenanceHighlighted } from '@/features/maintenance/hooks/use-maintenance';
import { useSetPmPeriodExecutionHighlighted } from '@/features/pm-programs/hooks/use-pm-period-executions';
import { useSetWorkOrderHighlighted } from '@/features/work-orders/hooks/use-work-orders';
import { ManualHighlightFormDialog } from '../components/manual-highlight-form-dialog';
import type { HighlightItem, HighlightType } from '../types/highlight.types';

const TYPE_META: Record<HighlightType, { label: string; icon: LucideIcon }> = {
  CORRECTIVE_MAINTENANCE: { label: 'Corrective Maintenance', icon: Wrench },
  PM_EXECUTION: { label: 'Preventive Maintenance', icon: CalendarClock },
  WORK_ORDER: { label: 'Work Order', icon: ClipboardList },
  MANUAL: { label: 'Manual', icon: PenLine },
};

function fmtDate(value: string | null) {
  return value ? new Date(value).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

// Halaman gabungan 3 sumber (lihat backend HighlightsService) — pekerjaan yang ditandai
// bintang supaya mudah dipantau tanpa harus bolak-balik ke 3 modul berbeda. Klik baris
// membuka halaman/dialog asli modul tsb (linkTo dari backend); klik bintang di sini
// langsung membatalkan highlight tanpa pindah halaman (mirip unstar di bookmark manager).
export function HighlightsPage() {
  const navigate = useNavigate();
  const { data: items, isLoading } = useHighlights();

  const canEditCm = usePermission('CORRECTIVE_MAINTENANCE', 'edit');
  const canEditPm = usePermission('PM_EXECUTION', 'edit');
  const canEditWo = usePermission('WORK_ORDER', 'edit');
  const canEditManual = usePermission('HIGHLIGHT', 'edit');
  const canCreateManual = usePermission('HIGHLIGHT', 'create');
  const canDeleteManual = usePermission('HIGHLIGHT', 'delete');

  const cmMutation = useSetMaintenanceHighlighted();
  const pmMutation = useSetPmPeriodExecutionHighlighted();
  const woMutation = useSetWorkOrderHighlighted();
  const manualMutation = useUpdateManualHighlight();
  const deleteManualMutation = useDeleteManualHighlight();

  function canEdit(type: HighlightType) {
    if (type === 'CORRECTIVE_MAINTENANCE') return canEditCm;
    if (type === 'PM_EXECUTION') return canEditPm;
    if (type === 'MANUAL') return canEditManual;
    return canEditWo;
  }

  function isToggling(item: HighlightItem) {
    const mutation =
      item.type === 'CORRECTIVE_MAINTENANCE'
        ? cmMutation
        : item.type === 'PM_EXECUTION'
          ? pmMutation
          : item.type === 'MANUAL'
            ? manualMutation
            : woMutation;
    return mutation.isPending && (mutation.variables as { id?: string } | undefined)?.id === item.id;
  }

  // Halaman ini hanya pernah membatalkan highlight (tidak pernah menandai baru), jadi dialog
  // konfirmasi di sini selalu bertindak sebagai "Batalkan Highlight?" — targetHighlighted selalu false.
  // Untuk entry MANUAL, "membatalkan highlight" = menandai status COMPLETED (record TIDAK
  // dihapus, hanya hilang dari daftar aktif — lihat ManualHighlightFormDialog untuk hapus permanen).
  const [pendingItem, setPendingItem] = useState<HighlightItem | null>(null);
  const isConfirmPending = pendingItem ? isToggling(pendingItem) : false;

  // State dialog tambah/edit entry Highlight manual.
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [editingManualId, setEditingManualId] = useState<string | null>(null);

  // State konfirmasi hapus permanen entry manual (beda dari pendingItem di atas — ini
  // menghapus record, bukan sekadar menandai selesai).
  const [deletingItem, setDeletingItem] = useState<HighlightItem | null>(null);

  function openManualDialog(id: string | null) {
    setEditingManualId(id);
    setManualDialogOpen(true);
  }

  function handleRowOpen(item: HighlightItem) {
    if (item.type === 'MANUAL') {
      openManualDialog(item.id);
    } else {
      navigate(item.linkTo);
    }
  }

  async function confirmUnhighlight() {
    if (!pendingItem) return;
    try {
      if (pendingItem.type === 'CORRECTIVE_MAINTENANCE') {
        await cmMutation.mutateAsync({ id: pendingItem.id, isHighlighted: false });
      } else if (pendingItem.type === 'PM_EXECUTION') {
        await pmMutation.mutateAsync({ id: pendingItem.id, isHighlighted: false });
      } else if (pendingItem.type === 'MANUAL') {
        await manualMutation.mutateAsync({ id: pendingItem.id, payload: { status: 'COMPLETED' } });
      } else {
        await woMutation.mutateAsync({ id: pendingItem.id, isHighlighted: false });
      }
      notifyHighlightToggled(false);
      setPendingItem(null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal membatalkan highlight'));
      setPendingItem(null);
    }
  }

  async function confirmDeleteManual() {
    if (!deletingItem) return;
    try {
      await deleteManualMutation.mutateAsync(deletingItem.id);
      toast.success('Highlight manual berhasil dihapus');
      setDeletingItem(null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menghapus highlight manual'));
      setDeletingItem(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Star}
        title="Highlight Pekerjaan"
        description="Pekerjaan Corrective Maintenance, Preventive Maintenance, Work Order, dan entry manual yang ditandai untuk dipantau — otomatis hilang dari daftar ini begitu selesai/batal."
        action={
          canCreateManual ? (
            <Button onClick={() => openManualDialog(null)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Tambah Manual
            </Button>
          ) : undefined
        }
      />

      <Card>
        {isLoading ? (
          <LoadingState columns={6} />
        ) : !items || items.length === 0 ? (
          <EmptyState
            icon={Star}
            message="Belum ada pekerjaan yang di-highlight. Tandai dari halaman Corrective Maintenance, Preventive Maintenance, Work Order, atau tambah manual."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-text-muted">
                  <th className="w-20 px-4 py-2.5">
                    <span className="sr-only">Highlight</span>
                  </th>
                  <th className="px-4 py-2.5">Tipe</th>
                  <th className="px-4 py-2.5">Equipment</th>
                  <th className="px-4 py-2.5">Pekerjaan</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const meta = TYPE_META[item.type];
                  return (
                    <tr key={`${item.type}-${item.id}`} {...dataRowProps(() => handleRowOpen(item))}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center">
                          <HighlightToggleButton
                            isHighlighted
                            onToggle={() => setPendingItem(item)}
                            canEdit={canEdit(item.type)}
                            isLoading={isToggling(item)}
                          />
                          {item.type === 'MANUAL' && canDeleteManual && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingItem(item);
                              }}
                              title="Hapus permanen"
                              aria-label="Hapus permanen"
                            >
                              <Trash2 className="h-4 w-4 text-text-muted hover:text-danger" />
                            </Button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text">
                          <meta.icon className="h-3.5 w-3.5 text-text-muted" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-text">
                        {item.equipmentTag ?? '—'}
                        {item.equipmentService && <span className="block text-xs text-text-muted">{item.equipmentService}</span>}
                      </td>
                      <td className="max-w-md truncate px-4 py-2.5 text-text" title={item.title}>
                        {item.title}
                      </td>
                      <td className="px-4 py-2.5 text-text-muted">{fmtDate(item.date)}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge value={item.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <HighlightConfirmDialog
        open={Boolean(pendingItem)}
        onOpenChange={(open) => !open && setPendingItem(null)}
        targetHighlighted={false}
        itemLabel={pendingItem?.title}
        loading={isConfirmPending}
        onConfirm={confirmUnhighlight}
      />

      <ManualHighlightFormDialog
        open={manualDialogOpen}
        onOpenChange={setManualDialogOpen}
        editingId={editingManualId}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => !open && setDeletingItem(null)}
        title="Hapus Highlight Manual?"
        description={`"${deletingItem?.title}" akan dihapus permanen dari daftar Highlight — berbeda dengan menandai Selesai, aksi ini tidak bisa dibatalkan.`}
        loading={deleteManualMutation.isPending}
        onConfirm={confirmDeleteManual}
      />
    </div>
  );
}

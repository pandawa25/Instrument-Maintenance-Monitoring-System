import { useEffect, useState } from 'react';
import { History, RotateCcw, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { toggleSort } from '@/components/shared/sortable-th';
import { usePermission } from '@/store/auth.store';
import {
  useNotificationLastImport,
  useNotificationList,
  useNotificationStageCounts,
  useNotificationTypes,
} from '../hooks/use-notifications';
import { NotificationStepper } from '../components/notification-stepper';
import { NotificationTable, type NotificationSortableField } from '../components/notification-table';
import { NotificationDetailDialog } from '../components/notification-detail-dialog';
import { NotificationImportDialog } from '../components/notification-import-dialog';
import {
  NOTIF_LIFECYCLE_LABEL,
  NOTIF_LIFECYCLE_ORDER,
  type NotificationLifecycleStage,
  type NotificationQueryParams,
} from '../types/notification.types';

const DEFAULT_PARAMS: NotificationQueryParams = {
  page: 1,
  limit: 20,
  search: '',
  sortBy: 'notifDate',
  sortOrder: 'desc',
};

interface Props {
  // Deep-link dari tab Work Order (lihat WorkOrderListPage): ?openNotif=<id> auto-buka
  // dialog detail Notification tersebut — pola sama dengan WorkOrderTabPanel.openIdFromUrl,
  // tapi disinkron lewat effect (bukan hanya initial state) karena kedua tab sudah sama-sama
  // ter-mount di halaman gabungan yang sama (navigasi lintas tab tidak remount komponen ini).
  openIdFromUrl?: string | null;
}

// Panel tab "Notifikasi" di halaman gabungan Notification & Work Order (lihat
// WorkOrderListPage) — struktur sama persis tab Work Order (stepper + filter + tabel +
// dialog), cuma stepper-nya 2 tahap dan tidak ada aksi Highlight/Catatan (field itu milik
// Work Order, bukan Notification).
export function NotificationListPage({ openIdFromUrl }: Props = {}) {
  // Permission create pada modul WORK_ORDER yang sama dipakai Notification (1 modul
  // gabungan, lihat NotificationsController backend).
  const canImport = usePermission('WORK_ORDER', 'create');
  const { data: lastImport } = useNotificationLastImport();
  const { data: notifTypes } = useNotificationTypes();
  const [params, setParams] = useState<NotificationQueryParams>(DEFAULT_PARAMS);
  const [tab, setTab] = useState<'all' | 'unmatched' | 'without-wo'>('all');
  const [viewingId, setViewingId] = useState<string | null>(openIdFromUrl ?? null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (openIdFromUrl) setViewingId(openIdFromUrl);
  }, [openIdFromUrl]);

  const effectiveParams: NotificationQueryParams = {
    ...params,
    unmatchedOnly: tab === 'unmatched' || undefined,
    withoutWorkOrderOnly: tab === 'without-wo' || undefined,
  };
  const { data, isLoading } = useNotificationList(effectiveParams);
  const { data: stageCounts } = useNotificationStageCounts(effectiveParams);

  function toggleStage(stage: NotificationLifecycleStage) {
    setParams((p) => ({ ...p, lifecycleStage: p.lifecycleStage === stage ? undefined : stage, page: 1 }));
  }

  function handleSort(field: NotificationSortableField) {
    setParams((p) => ({ ...p, ...toggleSort(p, field), page: 1 }));
  }

  const hasActiveFilter = Boolean(
    params.search || params.lifecycleStage || params.notifType || params.dateFrom || params.dateTo,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-text-muted">
          <History className="h-3.5 w-3.5" />
          {lastImport?.committedAt ? (
            <span>
              Data terakhir diupdate{' '}
              <span className="font-medium text-text">
                {new Date(lastImport.committedAt).toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {lastImport.filename && <> — file: {lastImport.filename}</>}
            </span>
          ) : (
            <span>Belum pernah ada import dari ERP</span>
          )}
        </div>
        {canImport && (
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <UploadCloud className="h-4 w-4" />
            Import Notification dari ERP
          </Button>
        )}
      </div>

      <Card className="p-4">
        <NotificationStepper counts={stageCounts} active={params.lifecycleStage} onToggle={toggleStage} />
      </Card>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-4">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === 'all' ? 'bg-primary text-white' : 'text-text-muted hover:bg-surface-2'}`}
          >
            Semua
          </button>
          <button
            type="button"
            onClick={() => setTab('without-wo')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === 'without-wo' ? 'bg-secondary text-white' : 'text-text-muted hover:bg-surface-2'}`}
          >
            Belum Ada Work Order
          </button>
          <button
            type="button"
            onClick={() => setTab('unmatched')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === 'unmatched' ? 'bg-warning text-white' : 'text-text-muted hover:bg-surface-2'}`}
          >
            Antrian Belum Terhubung
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <SearchInput
            value={params.search ?? ''}
            onChange={(search) => setParams((p) => ({ ...p, search, page: 1 }))}
            placeholder="Cari No. Notification / Deskripsi / Order..."
          />
          <Select
            className="w-40"
            value={params.notifType ?? ''}
            onChange={(e) => setParams((p) => ({ ...p, notifType: e.target.value || undefined, page: 1 }))}
            aria-label="Filter Notif Type"
          >
            <option value="">Semua Tipe</option>
            {notifTypes?.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
          <Select
            className="w-44"
            value={params.lifecycleStage ?? ''}
            onChange={(e) =>
              setParams((p) => ({
                ...p,
                lifecycleStage: (e.target.value || undefined) as NotificationLifecycleStage | undefined,
                page: 1,
              }))
            }
            aria-label="Filter Status Notifikasi"
          >
            <option value="">Semua Status</option>
            {NOTIF_LIFECYCLE_ORDER.map((stage) => (
              <option key={stage} value={stage}>
                {NOTIF_LIFECYCLE_LABEL[stage]}
              </option>
            ))}
          </Select>
          <input
            type="date"
            value={params.dateFrom ?? ''}
            onChange={(e) => setParams((p) => ({ ...p, dateFrom: e.target.value || undefined, page: 1 }))}
            className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text"
            aria-label="Dari tanggal (Notif. date)"
          />
          <input
            type="date"
            value={params.dateTo ?? ''}
            onChange={(e) => setParams((p) => ({ ...p, dateTo: e.target.value || undefined, page: 1 }))}
            className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text"
            aria-label="Sampai tanggal (Notif. date)"
          />
          {hasActiveFilter && (
            <Button variant="ghost" className="text-text-muted" onClick={() => setParams(DEFAULT_PARAMS)}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <NotificationTable
            rows={data?.data ?? []}
            isLoading={isLoading}
            onView={(row) => setViewingId(row.id)}
            sortBy={params.sortBy}
            sortOrder={params.sortOrder}
            onSort={handleSort}
          />
        </div>

        {data?.meta && <Pagination meta={data.meta} onPageChange={(page) => setParams((p) => ({ ...p, page }))} onLimitChange={(limit) => setParams((p) => ({ ...p, limit, page: 1 }))} />}
      </Card>

      <NotificationDetailDialog notificationId={viewingId} onOpenChange={(open) => !open && setViewingId(null)} />

      <NotificationImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ClipboardList, History, RotateCcw, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { PageHeader } from '@/components/shared/page-header';
import { Tabs, TabPanel } from '@/components/ui/tabs';
import { HighlightConfirmDialog } from '@/components/shared/highlight-confirm-dialog';
import { useHighlightConfirm } from '@/lib/use-highlight-confirm';
import {
  useWorkOrderLastImport,
  useWorkOrderList,
  useWorkOrderOrderTypes,
  useWorkOrderStageCounts,
  useSetWorkOrderHighlighted,
} from '../hooks/use-work-orders';
import { toggleSort } from '@/components/shared/sortable-th';
import { LifecycleStepper } from '../components/lifecycle-stepper';
import { WorkOrderTable, type WorkOrderSortableField } from '../components/work-order-table';
import { WorkOrderDetailDialog } from '../components/work-order-detail-dialog';
import { WorkOrderImportDialog } from '../components/work-order-import-dialog';
import { NotificationListPage } from '@/features/notifications/pages/notification-list-page';
import { usePermission } from '@/store/auth.store';
import type { WorkOrder, WorkOrderLifecycleStage, WorkOrderQueryParams } from '../types/work-order.types';

// Default sort by Basic Start Date (terbaru dulu) — paling relevan untuk tanggal kerja
// aktual di ERP, bukan urutan insert ke database. Lihat juga SORTABLE_FIELDS di
// WorkOrdersRepository (backend sudah siap kalau nanti perlu sort kolom lain).
const DEFAULT_PARAMS: WorkOrderQueryParams = {
  page: 1,
  limit: 20,
  search: '',
  sortBy: 'basicStartDate',
  sortOrder: 'desc',
};

// Modul gabungan "Notifikasi" & "Work Order" — ERP-nya punya 2 export TERPISAH (lihat
// catatan dual-source di schema.prisma backend), jadi ditampilkan sebagai 2 tab, bukan 1
// tabel gabungan seperti versi awal. Stepper di tiap tab = ringkasan + filter klik (bukan
// workflow yang bisa diubah manual). Tab "Antrian Belum Terhubung" di masing-masing panel
// memakai filter unmatchedOnly entity itu sendiri.
interface NavState {
  lifecycleStage?: WorkOrderLifecycleStage;
  tab?: 'all' | 'unmatched';
  // Tab luar mana yang aktif saat halaman dibuka dari tempat lain (mis. panel Dashboard).
  // Default diturunkan otomatis dari field lain di bawah kalau tidak di-set eksplisit.
  view?: 'notifications' | 'work-orders';
}

function WorkOrderTabPanel({ navState, openIdFromUrl }: { navState: NavState | null; openIdFromUrl: string | null }) {
  // Import ERP butuh permission create pada modul WORK_ORDER (sama dengan yang dicek
  // backend di POST import/preview & import/:batchId/commit) — BUKAN role Admin secara
  // khusus, supaya Teknisi (yang di seed default sudah dapat CRUD penuh modul ini) juga
  // bisa import, konsisten dengan hak akses yang sebenarnya di server.
  const canImport = usePermission('WORK_ORDER', 'create');
  // Hak toggle Highlight Pekerjaan disamakan dengan hak edit modul WORK_ORDER (lihat
  // backend: @RequirePermission(PermissionModule.WORK_ORDER, 'edit') di endpoint
  // PATCH /work-orders/:id/highlight).
  const canEditHighlight = usePermission('WORK_ORDER', 'edit');
  const { data: orderTypes } = useWorkOrderOrderTypes();
  const { data: lastImport } = useWorkOrderLastImport();
  const [params, setParams] = useState<WorkOrderQueryParams>({
    ...DEFAULT_PARAMS,
    lifecycleStage: navState?.lifecycleStage,
  });
  const [tab, setTab] = useState<'all' | 'unmatched'>(navState?.tab ?? 'all');
  // Deep-link dari halaman Highlight Pekerjaan ATAU dari link "No. Notification" di tab
  // Notifikasi: ?open=<id> auto-buka dialog detail WO tersebut tanpa perlu rute per-id (list
  // ini memang pakai dialog, bukan halaman detail). Disinkron lewat effect (bukan cuma
  // initial state) karena tab Notifikasi & Work Order sama-sama ter-mount di halaman
  // gabungan yang sama — klik link lintas tab tidak remount komponen ini.
  const [viewingId, setViewingId] = useState<string | null>(openIdFromUrl);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (openIdFromUrl) setViewingId(openIdFromUrl);
  }, [openIdFromUrl]);

  const effectiveParams: WorkOrderQueryParams = { ...params, unmatchedOnly: tab === 'unmatched' || undefined };
  const { data, isLoading } = useWorkOrderList(effectiveParams);
  const { data: stageCounts } = useWorkOrderStageCounts(effectiveParams);
  const highlightMutation = useSetWorkOrderHighlighted();
  const highlightConfirm = useHighlightConfirm<WorkOrder>({
    toggleMutation: highlightMutation,
    getId: (item) => item.id,
    getIsHighlighted: (item) => item.isHighlighted,
    getLabel: (item) => item.orderNo,
  });

  function toggleStage(stage: WorkOrderLifecycleStage) {
    setParams((p) => ({ ...p, lifecycleStage: p.lifecycleStage === stage ? undefined : stage, page: 1 }));
  }

  function handleSort(field: WorkOrderSortableField) {
    setParams((p) => ({ ...p, ...toggleSort(p, field), page: 1 }));
  }

  const hasActiveFilter = Boolean(
    params.search || params.lifecycleStage || params.orderType || params.dateFrom || params.dateTo,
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
            Import Work Order dari ERP
          </Button>
        )}
      </div>

      <Card className="p-4">
        <LifecycleStepper counts={stageCounts} active={params.lifecycleStage} onToggle={toggleStage} />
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
            placeholder="Cari No. Notification / Order / Deskripsi..."
          />
          <Select
            className="w-44"
            value={params.orderType ?? ''}
            onChange={(e) => setParams((p) => ({ ...p, orderType: e.target.value || undefined, page: 1 }))}
            aria-label="Filter Order Type"
          >
            <option value="">Semua Order Type</option>
            {orderTypes?.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
          <input
            type="date"
            value={params.dateFrom ?? ''}
            onChange={(e) => setParams((p) => ({ ...p, dateFrom: e.target.value || undefined, page: 1 }))}
            className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text"
            aria-label="Dari tanggal (Basic Start Date)"
          />
          <input
            type="date"
            value={params.dateTo ?? ''}
            onChange={(e) => setParams((p) => ({ ...p, dateTo: e.target.value || undefined, page: 1 }))}
            className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text"
            aria-label="Sampai tanggal (Basic Start Date)"
          />
          {hasActiveFilter && (
            <Button variant="ghost" className="text-text-muted" onClick={() => setParams(DEFAULT_PARAMS)}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <WorkOrderTable
            rows={data?.data ?? []}
            isLoading={isLoading}
            onView={(row) => setViewingId(row.id)}
            sortBy={params.sortBy}
            sortOrder={params.sortOrder}
            onSort={handleSort}
            canEditHighlight={canEditHighlight}
            onToggleHighlight={highlightConfirm.requestToggle}
            togglingHighlightId={highlightConfirm.isToggling ? highlightConfirm.pendingId : undefined}
          />
        </div>

        {data?.meta && <Pagination meta={data.meta} onPageChange={(page) => setParams((p) => ({ ...p, page }))} onLimitChange={(limit) => setParams((p) => ({ ...p, limit, page: 1 }))} />}
      </Card>

      <WorkOrderDetailDialog workOrderId={viewingId} onOpenChange={(open) => !open && setViewingId(null)} />

      <WorkOrderImportDialog open={importOpen} onOpenChange={setImportOpen} />

      <HighlightConfirmDialog
        open={Boolean(highlightConfirm.pendingItem)}
        onOpenChange={(open) => !open && highlightConfirm.cancel()}
        targetHighlighted={highlightConfirm.targetHighlighted}
        itemLabel={highlightConfirm.itemLabel}
        loading={highlightConfirm.isToggling}
        onConfirm={highlightConfirm.confirmToggle}
      />
    </div>
  );
}

export function WorkOrderListPage() {
  // State navigasi opsional dari halaman lain (mis. kartu/panel Dashboard) — pola sama
  // dengan EquipmentDetailPage (location.state?.mode) — supaya klik di Dashboard bisa
  // langsung membawa filter + tab luar yang relevan ke sini.
  const location = useLocation();
  const navState = location.state as NavState | null;
  const searchParams = new URLSearchParams(location.search);
  const openIdFromUrl = searchParams.get('open');
  // Deep-link dari link "No. Notification" di tabel/detail Work Order: ?openNotif=<id> auto-
  // buka dialog detail Notification tersebut di tab Notifikasi (lihat NotificationListPage).
  const openNotifIdFromUrl = searchParams.get('openNotif');
  // Default tab luar: kalau ada sinyal yang jelas-jelas soal Work Order (filter stage/tab
  // dari Dashboard, atau deep-link ?open= dari Highlight Pekerjaan), langsung ke tab Work
  // Order. ?openNotif= selalu ke tab Notifikasi. Selain itu default ke Notifikasi (tahap
  // pertama alur ERP: Notifikasi dulu baru eskalasi jadi Work Order).
  const [outerTab, setOuterTab] = useState<'notifications' | 'work-orders'>(
    navState?.view ??
      (openNotifIdFromUrl ? 'notifications' : navState?.lifecycleStage || navState?.tab || openIdFromUrl ? 'work-orders' : 'notifications'),
  );

  // Sinkron tab luar setiap kali query berubah (bukan hanya saat mount pertama) — supaya
  // klik link Notification <-> Work Order saat KEDUA tab sudah sama-sama ter-mount (sejak
  // ini 1 route gabungan) tetap memindahkan tab yang aktif, bukan cuma mengubah URL.
  useEffect(() => {
    if (openIdFromUrl) setOuterTab('work-orders');
    else if (openNotifIdFromUrl) setOuterTab('notifications');
  }, [openIdFromUrl, openNotifIdFromUrl]);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={ClipboardList}
        title="Notifikasi & Work Order"
        description="Data Notification & Work Order hasil import dari ERP (mis. SAP PM), terhubung ke Equipment lewat Tag Number. ERP mengekspor keduanya secara terpisah — status masing-masing independen."
      />

      <Tabs
        tabs={[
          { value: 'notifications', label: 'Notifikasi' },
          { value: 'work-orders', label: 'Work Order' },
        ]}
        value={outerTab}
        onChange={(v) => setOuterTab(v as 'notifications' | 'work-orders')}
      />

      <TabPanel active={outerTab === 'notifications'}>
        <NotificationListPage openIdFromUrl={openNotifIdFromUrl} />
      </TabPanel>

      <TabPanel active={outerTab === 'work-orders'}>
        <WorkOrderTabPanel navState={navState} openIdFromUrl={openIdFromUrl} />
      </TabPanel>
    </div>
  );
}

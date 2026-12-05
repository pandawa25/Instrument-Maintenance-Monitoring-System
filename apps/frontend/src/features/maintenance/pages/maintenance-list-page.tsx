import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Wrench, Download, RotateCcw, UploadCloud, History, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { HighlightConfirmDialog } from '@/components/shared/highlight-confirm-dialog';
import { useHighlightConfirm } from '@/lib/use-highlight-confirm';
import { PageHeader } from '@/components/shared/page-header';
import {
  useMaintenanceList,
  useDeleteMaintenance,
  useMaintenanceKpiSummary,
  useMaintenanceNeedsReviewCount,
  useMaintenanceStatusCounts,
  useSetMaintenanceHighlighted,
} from '../hooks/use-maintenance';
import { useAreasLookup } from '../hooks/use-maintenance-lookups';
import { exportMaintenance } from '../api/maintenance.api';
import { MaintenanceTable } from '../components/maintenance-table';
import { MaintenanceFormDialog } from '../components/maintenance-form-dialog';
import { EspkImportDialog } from '../components/espk-import-dialog';
import { useEspkLastImportInfo } from '../hooks/use-maintenance-import';
import { MaintenanceSummaryCards } from '../components/maintenance-summary-cards';
import { MaintenanceStatusTabs } from '../components/maintenance-status-tabs';
import { usePermission } from '@/store/auth.store';
import { toggleSort } from '@/components/shared/sortable-th';
import type { Maintenance, MaintenanceQueryParams, MaintenanceSortableField } from '../types/maintenance.types';
import { useQueryParamsState } from '@/lib/use-query-params-state';
import { useCrudDelete } from '@/lib/use-crud-dialog-state';
import { withBackState } from '@/lib/list-nav-state';

const DEFAULT_PARAMS: MaintenanceQueryParams = {
  page: 1,
  limit: 20,
  search: '',
  areaId: '',
  equipmentId: '',
  status: '',
  priority: '',
  dateFrom: '',
  dateTo: '',
  dateField: 'maintenanceDate',
  sortBy: 'maintenanceDate',
  sortOrder: 'desc',
  // Harus ada di DEFAULT_PARAMS (meski undefined) supaya useQueryParamsState ikut membaca
  // key ini balik dari URL — hook itu hanya meng-enumerasi key yang ada di objek default
  // (lihat use-query-params-state.ts), key yang tidak terdaftar di sini akan selalu hilang
  // lagi di render berikutnya walau sempat ditulis ke URL.
  needsReviewOnly: undefined,
};

export function MaintenanceListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const canCreate = usePermission('CORRECTIVE_MAINTENANCE', 'create');
  const canEdit = usePermission('CORRECTIVE_MAINTENANCE', 'edit');

  const [params, setParams] = useQueryParamsState<MaintenanceQueryParams>(DEFAULT_PARAMS);
  // Dialog ini sekarang cuma dipakai untuk "Buat e-SPK" (create) — View & Edit sudah
  // pindah ke halaman penuh MaintenanceDetailPage (/maintenance/:id).
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Dukung link "Buat e-SPK" dari TopHeader (/maintenance?quickCreate=1):
  // buka dialog create lalu bersihkan param-nya dari URL.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get('quickCreate') === '1' && canCreate) {
      setCreateDialogOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('quickCreate');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data, isLoading } = useMaintenanceList(params);
  const { data: kpiSummary, isLoading: kpiLoading } = useMaintenanceKpiSummary();
  const { data: statusCounts } = useMaintenanceStatusCounts(params);
  const { data: needsReviewCount } = useMaintenanceNeedsReviewCount();
  const { data: areas } = useAreasLookup();
  const { data: lastImport } = useEspkLastImportInfo();
  const deleteMutation = useDeleteMaintenance();
  const highlightMutation = useSetMaintenanceHighlighted();
  const highlightConfirm = useHighlightConfirm<Maintenance>({
    toggleMutation: highlightMutation,
    getId: (item) => item.id,
    getIsHighlighted: (item) => item.isHighlighted,
    getLabel: (item) => item.spkNumber ?? item.equipment?.tagNumber ?? 'maintenance ini',
  });
  const { deletingItem, setDeletingItem, confirmDelete } = useCrudDelete<Maintenance>({
    deleteMutation,
    getId: (item) => item.id,
    successMessage: (item) => `Data maintenance "${item.spkNumber ?? item.equipment?.tagNumber ?? '-'}" berhasil dihapus`,
    errorMessage: 'Gagal menghapus data maintenance',
  });

  async function handleExport() {
    setIsExporting(true);
    try {
      await exportMaintenance(params);
    } catch {
      toast.error('Gagal export data ke Excel');
    } finally {
      setIsExporting(false);
    }
  }

  function handleSort(field: MaintenanceSortableField) {
    setParams((p) => ({ ...p, ...toggleSort(p, field), page: 1 }));
  }


  return (
    <div className="space-y-4">
      <PageHeader
        icon={Wrench}
        title="Corrective Maintenance"
        description="Kelola dan pantau pekerjaan corrective maintenance instrumentasi."
        action={
          canCreate && (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setImportDialogOpen(true)}>
                <UploadCloud className="h-4 w-4" />
                Import ESPK
              </Button>
              <Button onClick={() => setCreateDialogOpen(true)}>
                <Plus className="h-4 w-4" />
                Buat e-SPK
              </Button>
            </div>
          )
        }
      />

      <div className="flex items-center gap-1.5 text-xs text-text-muted">
        <History className="h-3.5 w-3.5" />
        {lastImport?.committedAt ? (
          <span>
            Data Import ESPK terakhir diupdate{' '}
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
            {lastImport.insertedCount != null && <> ({lastImport.insertedCount} baris)</>}
            {lastImport.dateFrom && lastImport.dateTo && (
              <>
                {' '}
                — mencakup{' '}
                <span className="font-medium text-text">
                  {new Date(lastImport.dateFrom).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                  {' – '}
                  {new Date(lastImport.dateTo).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              </>
            )}
          </span>
        ) : (
          <span>Belum pernah ada Import ESPK</span>
        )}
      </div>

      <MaintenanceSummaryCards summary={kpiSummary} isLoading={kpiLoading} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 pt-3">
          <MaintenanceStatusTabs
            value={params.status ?? ''}
            counts={statusCounts}
            onChange={(status) => setParams((p) => ({ ...p, status, page: 1 }))}
          />

          {Boolean(needsReviewCount) && (
            <button
              type="button"
              onClick={() => setParams((p) => ({ ...p, needsReviewOnly: !p.needsReviewOnly || undefined, page: 1 }))}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                params.needsReviewOnly ? 'bg-warning text-white' : 'bg-warning/10 text-warning hover:bg-warning/20'
              }`}
              title="Baris hasil Import ESPK yang equipment/teknisi/failure category-nya belum lengkap"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Perlu Review ({needsReviewCount})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3 border-b border-border p-4">
          <SearchInput
            value={params.search ?? ''}
            onChange={(search) => setParams((p) => ({ ...p, search, page: 1 }))}
            placeholder="Cari No. e-SPK / tag number / deskripsi..."
          />

          <Select
            className="w-44"
            value={params.areaId}
            onChange={(e) => setParams((p) => ({ ...p, areaId: e.target.value, page: 1 }))}
          >
            <option value="">Semua Area</option>
            {areas?.map((area) => (
              <option key={area.id} value={area.id}>
                {area.areaCode}
              </option>
            ))}
          </Select>

          <Select
            className="w-36"
            value={params.priority}
            onChange={(e) =>
              setParams((p) => ({ ...p, priority: e.target.value as MaintenanceQueryParams['priority'], page: 1 }))
            }
          >
            <option value="">Semua Priority</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </Select>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">Filter Tanggal</label>
            <Select
              className="w-36"
              value={params.dateField ?? 'maintenanceDate'}
              onChange={(e) =>
                setParams((p) => ({
                  ...p,
                  dateField: e.target.value as MaintenanceQueryParams['dateField'],
                  page: 1,
                }))
              }
            >
              <option value="maintenanceDate">Tgl. Mulai</option>
              <option value="completionDate">Tgl. Selesai</option>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">Dari Tanggal</label>
            <Input
              type="date"
              className="w-40"
              value={params.dateFrom ?? ''}
              onChange={(e) => setParams((p) => ({ ...p, dateFrom: e.target.value, page: 1 }))}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">Sampai Tanggal</label>
            <Input
              type="date"
              className="w-40"
              value={params.dateTo ?? ''}
              onChange={(e) => setParams((p) => ({ ...p, dateTo: e.target.value, page: 1 }))}
            />
          </div>

          <Button variant="outline" onClick={() => setParams(DEFAULT_PARAMS)}>
            <RotateCcw className="h-4 w-4" />
            Reset
          </Button>

          <Button variant="outline" className="ml-auto" onClick={handleExport} disabled={isExporting}>
            <Download className="h-4 w-4" />
            {isExporting ? 'Mengekspor...' : 'Export'}
          </Button>
        </div>

        <div className="overflow-x-auto">
          <MaintenanceTable
            items={data?.data ?? []}
            isLoading={isLoading}
            canEdit={canEdit}
            sortBy={params.sortBy}
            sortOrder={params.sortOrder}
            onSort={handleSort}
            onEdit={(item) => navigate(`/maintenance/${item.id}`, { state: withBackState(location, { mode: 'edit' }) })}
            onDelete={setDeletingItem}
            onView={(item) => navigate(`/maintenance/${item.id}`, { state: withBackState(location) })}
            onToggleHighlight={highlightConfirm.requestToggle}
            togglingHighlightId={highlightConfirm.isToggling ? highlightConfirm.pendingId : undefined}
          />
        </div>

        {data?.meta && (
          <Pagination meta={data.meta} onPageChange={(page) => setParams((p) => ({ ...p, page }))} onLimitChange={(limit) => setParams((p) => ({ ...p, limit, page: 1 }))} />
        )}
      </Card>

      <MaintenanceFormDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} />
      <EspkImportDialog open={importDialogOpen} onOpenChange={setImportDialogOpen} />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => !open && setDeletingItem(null)}
        title="Hapus Data Maintenance"
        description={`Data corrective maintenance ${deletingItem?.spkNumber ? `"${deletingItem.spkNumber}" ` : ''}untuk equipment "${deletingItem?.equipment?.tagNumber ?? '-'}" akan dihapus.`}
        loading={deleteMutation.isPending}
        onConfirm={confirmDelete}
      />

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

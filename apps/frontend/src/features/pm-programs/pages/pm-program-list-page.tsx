import { useLocation, useNavigate } from 'react-router-dom';
import { CalendarClock, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { useVendorsLookup } from '@/features/vendors/hooks/use-vendors';
import { usePmProgramList, useDeletePmProgram } from '../hooks/use-pm-programs';
import { PmProgramTable } from '../components/pm-program-table';
import { PmProgramFormDialog } from '../components/pm-program-form-dialog';
import { usePermission } from '@/store/auth.store';
import type { PmProgramListItem, PmProgramQueryParams } from '../types/pm-program.types';
import { useQueryParamsState } from '@/lib/use-query-params-state';
import { useCrudDialogState, useCrudDelete } from '@/lib/use-crud-dialog-state';
import { withBackState } from '@/lib/list-nav-state';

const DEFAULT_PARAMS: PmProgramQueryParams = { page: 1, limit: 20, search: '', status: '', vendorId: '' };

export function PmProgramListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // Modul PM_PROGRAM = metadata program (judul/vendor/frekuensi/jadwal). Vendor
  // hanya punya PM_PROGRAM 'view' (untuk navigasi ke periode), tidak create/edit/delete.
  const canCreate = usePermission('PM_PROGRAM', 'create');
  const canEdit = usePermission('PM_PROGRAM', 'edit');

  const [params, setParams] = useQueryParamsState<PmProgramQueryParams>(DEFAULT_PARAMS);
  // PmProgramFormDialog cuma butuh ID (fetch detail sendiri), jadi editingItem di sini
  // dipakai sekadar untuk tahu ID yang dipilih -- lihat dialog.editingItem?.id di bawah.
  const dialog = useCrudDialogState<PmProgramListItem>();

  const { data, isLoading } = usePmProgramList(params);
  const { data: vendors } = useVendorsLookup();
  const deleteMutation = useDeletePmProgram();
  const { deletingItem, setDeletingItem, confirmDelete } = useCrudDelete<PmProgramListItem>({
    deleteMutation,
    getId: (item) => item.id,
    successMessage: (item) => `PM Program "${item.name}" berhasil dihapus`,
    errorMessage: 'Gagal menghapus PM Program',
  });

  function openDetail(item: PmProgramListItem) {
    navigate(`/pm-programs/${item.id}`, { state: withBackState(location) });
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={CalendarClock}
        title="Preventive Maintenance Program"
        description="Kelola program PM (judul, periode, vendor, dan equipment yang dicakup)."
        action={
          canCreate && (
            <Button onClick={dialog.openCreate}>
              <Plus className="h-4 w-4" />
              Tambah PM Program
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <SearchInput
            value={params.search ?? ''}
            onChange={(search) => setParams((p) => ({ ...p, search, page: 1 }))}
            placeholder="Cari judul PM program..."
          />
          <Select
            className="w-44"
            value={params.vendorId}
            onChange={(e) => setParams((p) => ({ ...p, vendorId: e.target.value, page: 1 }))}
          >
            <option value="">Semua Vendor</option>
            {vendors?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
          <Select
            className="w-40"
            value={params.status}
            onChange={(e) => setParams((p) => ({ ...p, status: e.target.value as PmProgramQueryParams['status'], page: 1 }))}
          >
            <option value="">Semua Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
        </div>

        <div className="overflow-x-auto">
          <PmProgramTable
            programs={data?.data ?? []}
            isLoading={isLoading}
            canEdit={canEdit}
            onEdit={dialog.openEdit}
            onDelete={setDeletingItem}
            onView={openDetail}
          />
        </div>

        {data?.meta && <Pagination meta={data.meta} onPageChange={(page) => setParams((p) => ({ ...p, page }))} onLimitChange={(limit) => setParams((p) => ({ ...p, limit, page: 1 }))} />}
      </Card>

      <PmProgramFormDialog open={dialog.formOpen} onOpenChange={dialog.setFormOpen} programId={dialog.editingItem?.id ?? null} />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => !open && setDeletingItem(null)}
        title="Hapus PM Program"
        description={`PM Program "${deletingItem?.name}" akan dihapus. Aksi ini ditolak jika program masih memiliki periode — nonaktifkan (status Inactive) untuk menghentikan tanpa menghapus histori.`}
        loading={deleteMutation.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

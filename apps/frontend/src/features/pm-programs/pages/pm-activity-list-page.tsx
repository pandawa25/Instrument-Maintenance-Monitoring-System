import { useState } from 'react';
import { CalendarClock, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { PageHeader } from '@/components/shared/page-header';
import { toggleSort } from '@/components/shared/sortable-th';
import { useQueryParamsState } from '@/lib/use-query-params-state';
import { usePermission } from '@/store/auth.store';
import { useAreasLookup } from '@/features/maintenance/hooks/use-maintenance-lookups';
import { useVendorsLookup } from '@/features/vendors/hooks/use-vendors';
import { useAllPmPeriodExecutions, usePmActivityStatusCounts } from '../hooks/use-pm-period-executions';
import { usePmProgramsLookup } from '../hooks/use-pm-programs';
import { PmActivityTable } from '../components/pm-activity-table';
import { PmActivitySummaryCards } from '../components/pm-activity-summary-cards';
import { PmExecutionFormDialog } from '../components/pm-execution-form-dialog';
import type { PmActivityListItem, PmActivityQueryParams, PmActivitySortableField } from '../types/pm-period.types';

const DEFAULT_PARAMS: PmActivityQueryParams = {
  page: 1,
  limit: 20,
  search: '',
  areaId: '',
  vendorId: '',
  pmProgramId: '',
  status: '',
  dateFrom: '',
  dateTo: '',
  dateField: 'plannedDate',
  sortBy: 'plannedDate',
  sortOrder: 'desc',
};

export function PmActivityListPage() {
  const canEdit = usePermission('PM_EXECUTION', 'edit');

  const [params, setParams] = useQueryParamsState<PmActivityQueryParams>(DEFAULT_PARAMS);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data, isLoading } = useAllPmPeriodExecutions(params);
  const { data: statusCounts, isLoading: statusCountsLoading } = usePmActivityStatusCounts(params);
  const { data: areas } = useAreasLookup();
  const { data: vendors } = useVendorsLookup();
  const { data: programs } = usePmProgramsLookup();

  function handleSort(field: PmActivitySortableField) {
    setParams((p) => ({ ...p, ...toggleSort(p, field), page: 1 }));
  }

  function handleRowClick(item: PmActivityListItem) {
    setEditingId(item.id);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={CalendarClock}
        title="Aktivitas PM"
        description="Daftar aktivitas preventive maintenance lintas program, vendor, dan periode — bisa difilter per tanggal."
      />

      <PmActivitySummaryCards counts={statusCounts} isLoading={statusCountsLoading} />

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-border p-4">
          <SearchInput
            value={params.search ?? ''}
            onChange={(search) => setParams((p) => ({ ...p, search, page: 1 }))}
            placeholder="Cari tag number / nama PM Program / vendor..."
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
            className="w-44"
            value={params.vendorId}
            onChange={(e) => setParams((p) => ({ ...p, vendorId: e.target.value, page: 1 }))}
          >
            <option value="">Semua Vendor</option>
            {vendors?.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name}
              </option>
            ))}
          </Select>

          <Select
            className="w-48"
            value={params.pmProgramId}
            onChange={(e) => setParams((p) => ({ ...p, pmProgramId: e.target.value, page: 1 }))}
          >
            <option value="">Semua PM Program</option>
            {programs?.data.map((program) => (
              <option key={program.id} value={program.id}>
                {program.name}
              </option>
            ))}
          </Select>

          <Select
            className="w-36"
            value={params.status}
            onChange={(e) =>
              setParams((p) => ({ ...p, status: e.target.value as PmActivityQueryParams['status'], page: 1 }))
            }
          >
            <option value="">Semua Status</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>

          <div>
            <label className="mb-1 block text-xs font-medium text-text-muted">Filter Tanggal</label>
            <Select
              className="w-36"
              value={params.dateField ?? 'plannedDate'}
              onChange={(e) =>
                setParams((p) => ({ ...p, dateField: e.target.value as PmActivityQueryParams['dateField'], page: 1 }))
              }
            >
              <option value="plannedDate">Tgl. Rencana</option>
              <option value="executionDate">Tgl. Eksekusi</option>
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
        </div>

        <div className="overflow-x-auto">
          <PmActivityTable
            items={data?.data ?? []}
            isLoading={isLoading}
            sortBy={params.sortBy}
            sortOrder={params.sortOrder}
            onSort={handleSort}
            onRowClick={handleRowClick}
          />
        </div>

        {data?.meta && <Pagination meta={data.meta} onPageChange={(page) => setParams((p) => ({ ...p, page }))} onLimitChange={(limit) => setParams((p) => ({ ...p, limit, page: 1 }))} />}
      </Card>

      <PmExecutionFormDialog
        open={Boolean(editingId)}
        onOpenChange={(open) => !open && setEditingId(null)}
        executionId={editingId}
        canEdit={canEdit}
      />
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { StatusBadge } from '@/components/shared/status-badge';
import { PageHeader } from '@/components/shared/page-header';
import { LoadingState } from '@/components/shared/loading-state';
import { usePermission } from '@/store/auth.store';
import { usePmProgramCoverage, usePmProgramDetail, useResyncPmProgramPeriods } from '../hooks/use-pm-programs';
import { getErrorMessage } from '@/lib/axios';
import { usePmPeriods } from '../hooks/use-pm-periods';
import type { PmPeriodListItem } from '../types/pm-period.types';
import { PmPeriodList } from '../components/pm-period-list';
import { PmPeriodFormDialog } from '../components/pm-period-form-dialog';
import { PmExecutionFormDialog } from '../components/pm-execution-form-dialog';
import { addFrequencyInterval, toDateInputValue } from '../utils/frequency';
import { resolveBackTo } from '@/lib/list-nav-state';

const FREQUENCY_UNIT_LABEL: Record<string, string> = {
  DAY: 'Hari',
  WEEK: 'Minggu',
  MONTH: 'Bulan',
  YEAR: 'Tahun',
};

export function PmProgramDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  // Dipisah sesuai desain matriks role: PM_PROGRAM = metadata & jadwal periode
  // (Admin/Teknisi only — edit metadata program sendiri dilakukan dari halaman
  // list lewat PmProgramFormDialog), PM_EXECUTION = isi hasil checklist per
  // equipment (Vendor juga boleh, tapi tidak boleh tambah/hapus periode atau
  // ubah program).
  const canCreatePeriod = usePermission('PM_PROGRAM', 'create');
  const canEditPeriod = usePermission('PM_PROGRAM', 'edit');
  const canDeletePeriod = usePermission('PM_PROGRAM', 'delete');
  const canEditExecution = usePermission('PM_EXECUTION', 'edit');

  const [periodDialogOpen, setPeriodDialogOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState<PmPeriodListItem | null>(null);
  // Deep-link dari halaman Highlight Pekerjaan: ?openExecution=<id> auto-buka dialog
  // checklist execution tersebut (tidak ada rute detail standalone untuk 1 execution).
  const openExecutionFromUrl = new URLSearchParams(location.search).get('openExecution');
  const [executionId, setExecutionId] = useState<string | null>(openExecutionFromUrl);

  const { data: program, isLoading: isLoadingProgram } = usePmProgramDetail(id);
  const { data: periods, isLoading: isLoadingPeriods } = usePmPeriods(id);
  const resyncMutation = useResyncPmProgramPeriods();

  const isPerPeriod = program?.equipmentScopeMode === 'PER_PERIOD';
  // Rentang tahun ditentukan USER saat Program dibuat (coverageStartYear/coverageEndYear,
  // mis. 2024-2028 sesuai durasi kontrak) — bukan dihitung otomatis dari currentYear±2.
  // Fallback currentYear±2 hanya untuk Program PER_PERIOD lama yang dibuat sebelum field
  // ini ada (coverage years masih null).
  const coverageYearOptions = useMemo(() => {
    if (program?.coverageStartYear && program?.coverageEndYear) {
      const length = program.coverageEndYear - program.coverageStartYear + 1;
      return Array.from({ length }, (_, i) => program.coverageStartYear! + i);
    }
    const fallbackYear = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, i) => fallbackYear - 2 + i);
  }, [program?.coverageStartYear, program?.coverageEndYear]);
  const [coverageYear, setCoverageYear] = useState(new Date().getFullYear());
  const { data: coverage } = usePmProgramCoverage(id, coverageYear, isPerPeriod);

  // Kalau tahun yang sedang dipilih di luar rentang coverageStartYear-coverageEndYear
  // Program ini (mis. masih default currentYear), pindahkan ke tahun pertama rentangnya.
  useEffect(() => {
    if (coverageYearOptions.length > 0 && !coverageYearOptions.includes(coverageYear)) {
      setCoverageYear(coverageYearOptions[0]);
    }
  }, [coverageYearOptions, coverageYear]);

  async function handleResyncPeriods() {
    if (!id) return;
    try {
      const result = await resyncMutation.mutateAsync(id);
      if (result.added === 0 && result.hardDeleted === 0 && result.cancelled === 0) {
        toast.success('Equipment Periode sudah sinkron, tidak ada yang perlu diubah');
      } else {
        toast.success(
          `Sinkron selesai (${result.periodsChecked} periode) — ${result.added} equipment ditambahkan, ${result.hardDeleted} dihapus, ${result.cancelled} ditandai dibatalkan`,
        );
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Gagal menyinkronkan equipment Periode'));
    }
  }

  // Dikelompokkan per Instrument Type supaya 300+ equipment tidak jadi satu daftar tag
  // number yang rata tanpa konteks (lihat permintaan "pisahkan berdasarkan nama equipment").
  const equipmentGroups = useMemo(() => {
    if (!program) return [];
    const groups = new Map<string, { name: string; items: typeof program.equipment }>();
    for (const eq of program.equipment) {
      const key = eq.instrumentName?.id ?? 'unknown';
      const name = eq.instrumentName?.name ?? 'Lainnya';
      if (!groups.has(key)) groups.set(key, { name, items: [] });
      groups.get(key)!.items.push(eq);
    }
    return Array.from(groups.values())
      .map((g) => ({ ...g, items: [...g.items].sort((a, b) => a.tagNumber.localeCompare(b.tagNumber)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [program]);

  // Usulan tanggal periode berikutnya. Nomor periode sendiri diusulkan oleh backend
  // (lihat useNextPmPeriodNumber di form) karena harus ikut menghitung periode yang sudah dihapus.
  const suggestedDate = useMemo(() => {
    if (!program) return toDateInputValue(new Date());
    const latest = periods?.[0]; // findManyByProgram orders periodNumber desc
    const baseDate = latest ? new Date(latest.plannedDate) : new Date(program.startDate);
    const next = latest ? addFrequencyInterval(baseDate, program.frequencyValue, program.frequencyUnit) : baseDate;
    return toDateInputValue(next);
  }, [program, periods]);

  if (isLoadingProgram || !program) {
    return <LoadingState />;
  }

  return (
    <div className="space-y-5">
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate(resolveBackTo(location, '/pm-programs'))}>
          <ArrowLeft className="h-4 w-4" />
          Kembali ke daftar PM Program
        </Button>
      </div>

      <PageHeader
        icon={CalendarClock}
        title={program.name}
        description={`Vendor: ${program.vendor.name} · Frekuensi: ${program.frequencyValue} ${
          FREQUENCY_UNIT_LABEL[program.frequencyUnit] ?? program.frequencyUnit
        } · Mulai ${new Date(program.startDate).toLocaleDateString('id-ID')}`}
        action={
          <div className="flex items-center gap-2">
            {/* Tombol ini tidak relevan untuk mode PER_PERIOD — auto-sync memang sengaja
                dimatikan untuk mode itu (lihat PmProgramsRepository.update()). */}
            {canCreatePeriod && !isPerPeriod && (
              <Button variant="outline" size="sm" onClick={handleResyncPeriods} disabled={resyncMutation.isPending}>
                <RefreshCw className={`h-3.5 w-3.5 ${resyncMutation.isPending ? 'animate-spin' : ''}`} />
                Sinkronkan Equipment
              </Button>
            )}
            <StatusBadge value={program.status} />
          </div>
        }
      />

      <Card className="p-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <SummaryStat label={isPerPeriod ? 'Total Pool Equipment' : 'Total Equipment'} value={program.equipment.length} />
          <SummaryStat label="Total Periode" value={program.totalPeriod} />
          <SummaryStat label="Checklist Item" value={program.checklistItems.length} />
        </div>

        {program.equipment.length > 0 && (
          <div className="mt-4 space-y-3">
            <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
              {isPerPeriod ? 'Pool Equipment (Master)' : 'Equipment Tercakup'}
            </p>
            {equipmentGroups.map((group) => (
              <div key={group.name}>
                <p className="mb-1.5 text-xs font-semibold text-text">
                  {group.name} <span className="font-normal text-text-muted">({group.items.length})</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {group.items.map((eq) => (
                    <span key={eq.id} className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-xs text-text">
                      {eq.tagNumber}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {isPerPeriod && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-text-muted">Cakupan Tahunan</p>
              {program.coverageStartYear && program.coverageEndYear && (
                <p className="mt-0.5 text-xs text-text-muted">
                  Rentang kontrak: {program.coverageStartYear}–{program.coverageEndYear}
                </p>
              )}
            </div>
            <Select
              value={String(coverageYear)}
              onChange={(e) => setCoverageYear(Number(e.target.value))}
              aria-label="Pilih tahun cakupan"
              className="w-28"
            >
              {coverageYearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </Select>
          </div>
          {coverage ? (
            <p className="text-2xl font-semibold text-text">
              {coverage.completed} / {coverage.totalPool}{' '}
              <span className="text-sm font-normal text-text-muted">equipment selesai ({coverage.percentage}%)</span>
            </p>
          ) : (
            <p className="text-sm text-text-muted">Memuat...</p>
          )}
        </Card>
      )}

      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-text">Periode PM</h3>
        {canCreatePeriod && (
          <Button size="sm" onClick={() => setPeriodDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            Tambah Periode
          </Button>
        )}
      </div>

      {isLoadingPeriods ? (
        <LoadingState message="Memuat periode..." />
      ) : (
        <PmPeriodList
          periods={periods ?? []}
          canEdit={canDeletePeriod}
          canEditPeriod={canEditPeriod}
          onEditPeriod={setEditingPeriod}
          canEditExecution={canEditExecution}
          onFillExecution={setExecutionId}
        />
      )}

      {id && (
        <PmPeriodFormDialog
          open={periodDialogOpen || Boolean(editingPeriod)}
          onOpenChange={(open) => {
            if (!open) {
              setPeriodDialogOpen(false);
              setEditingPeriod(null);
            }
          }}
          programId={id}
          period={editingPeriod}
          suggestedDate={suggestedDate}
        />
      )}

      <PmExecutionFormDialog
        open={Boolean(executionId)}
        onOpenChange={(open) => !open && setExecutionId(null)}
        executionId={executionId}
        canEdit={canEditExecution}
      />
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2">
      <p className="text-xs text-text-muted">{label}</p>
      <p className="text-lg font-semibold text-text">{value}</p>
    </div>
  );
}

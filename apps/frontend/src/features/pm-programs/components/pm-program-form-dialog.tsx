import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { LoadingState } from '@/components/shared/loading-state';
import { useVendorsLookup } from '@/features/vendors/hooks/use-vendors';
import { usePmActivityTypesLookup } from '@/features/pm-activity-types/hooks/use-pm-activity-types';
import { useCreatePmProgram, usePmProgramDetail, useUpdatePmProgram } from '../hooks/use-pm-programs';
import { useEquipmentOptions } from '../hooks/use-equipment-options';
import { EquipmentPickerList } from './equipment-picker-list';
import type { PmProgramFormValues } from '../types/pm-program.types';
import { getErrorMessage } from '@/lib/axios';

const EMPTY_FORM: PmProgramFormValues = {
  name: '',
  frequencyValue: 1,
  frequencyUnit: 'MONTH',
  vendorId: '',
  startDate: '',
  status: 'ACTIVE',
  remarks: '',
  equipmentScopeMode: 'FULL',
  coverageStartYear: undefined,
  coverageEndYear: undefined,
  equipmentIds: [],
  checklistItems: [],
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  programId?: string | null; // null/undefined = mode create
}

export function PmProgramFormDialog({ open, onOpenChange, programId }: Props) {
  const [form, setForm] = useState<PmProgramFormValues>(EMPTY_FORM);
  const [bulkActivityTypeIds, setBulkActivityTypeIds] = useState<string[]>([]);

  const isEdit = Boolean(programId);

  const createMutation = useCreatePmProgram();
  const updateMutation = useUpdatePmProgram();
  const { data: vendors } = useVendorsLookup();
  const { data: activityTypes } = usePmActivityTypesLookup();
  const { data: equipmentOptions } = useEquipmentOptions();
  const { data: program, isLoading: isLoadingDetail } = usePmProgramDetail(isEdit ? programId! : undefined);

  const isSaving = createMutation.isPending || updateMutation.isPending;
  // Mode equipment dikunci begitu Program sudah punya Periode (lihat PmProgramsService.update()
  // — backend menolak perubahan equipmentScopeMode di kondisi yang sama).
  const isScopeModeLocked = isEdit && (program?.totalPeriod ?? 0) > 0;

  useEffect(() => {
    if (open && (!isEdit || program)) {
      setForm(
        program
          ? {
              name: program.name,
              frequencyValue: program.frequencyValue,
              frequencyUnit: program.frequencyUnit,
              vendorId: program.vendor.id,
              startDate: program.startDate.slice(0, 10),
              status: program.status,
              remarks: program.remarks ?? '',
              equipmentScopeMode: program.equipmentScopeMode,
              coverageStartYear: program.coverageStartYear ?? undefined,
              coverageEndYear: program.coverageEndYear ?? undefined,
              equipmentIds: program.equipment.map((e) => e.id),
              checklistItems: program.checklistItems.map((c) => ({
                activityTypeId: c.activityType.id,
                description: c.description ?? '',
                sortOrder: c.sortOrder,
              })),
            }
          : EMPTY_FORM,
      );
      setBulkActivityTypeIds([]);
    }
  }, [open, program, isEdit]);

  function addChecklistItem() {
    setForm((f) => ({
      ...f,
      checklistItems: [...f.checklistItems, { activityTypeId: activityTypes?.[0]?.id ?? '', description: '' }],
    }));
  }

  function toggleBulkActivityType(id: string) {
    setBulkActivityTypeIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  // Tambah banyak checklist item sekaligus dari Activity Type yang dicentang — deskripsi
  // dikosongkan dulu, tetap bisa diisi/diedit per baris sesudahnya seperti biasa.
  function addBulkChecklistItems() {
    if (bulkActivityTypeIds.length === 0) return;
    setForm((f) => ({
      ...f,
      checklistItems: [
        ...f.checklistItems,
        ...bulkActivityTypeIds.map((activityTypeId) => ({ activityTypeId, description: '' })),
      ],
    }));
    setBulkActivityTypeIds([]);
  }

  function updateChecklistItem(index: number, patch: Partial<PmProgramFormValues['checklistItems'][number]>) {
    setForm((f) => ({
      ...f,
      checklistItems: f.checklistItems.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function removeChecklistItem(index: number) {
    setForm((f) => ({ ...f, checklistItems: f.checklistItems.filter((_, i) => i !== index) }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (form.equipmentIds.length === 0) {
      toast.error('Pilih minimal 1 equipment yang dicakup program ini');
      return;
    }

    if (form.equipmentScopeMode === 'PER_PERIOD') {
      if (!form.coverageStartYear || !form.coverageEndYear) {
        toast.error('Tahun Mulai Cakupan dan Tahun Selesai Cakupan wajib diisi untuk mode PER_PERIOD');
        return;
      }
      if (form.coverageEndYear < form.coverageStartYear) {
        toast.error('Tahun Selesai Cakupan harus >= Tahun Mulai Cakupan');
        return;
      }
    }

    try {
      const payload: PmProgramFormValues = {
        ...form,
        remarks: form.remarks || undefined,
        coverageStartYear: form.equipmentScopeMode === 'PER_PERIOD' ? form.coverageStartYear : undefined,
        coverageEndYear: form.equipmentScopeMode === 'PER_PERIOD' ? form.coverageEndYear : undefined,
        checklistItems: form.checklistItems
          .filter((item) => item.activityTypeId)
          .map((item, index) => ({ ...item, sortOrder: index })),
      };
      if (isEdit && programId) {
        await updateMutation.mutateAsync({ id: programId, payload });
        toast.success('PM Program berhasil diperbarui');
      } else {
        await createMutation.mutateAsync(payload);
        toast.success('PM Program berhasil ditambahkan');
      }
      onOpenChange(false);
    } catch (err: any) {
      toast.error(getErrorMessage(err, 'Gagal menyimpan PM Program'));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit PM Program' : 'Tambah PM Program'}</DialogTitle>
        </DialogHeader>

        {isEdit && isLoadingDetail ? (
          <LoadingState />
        ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label htmlFor="name">Judul PM Program</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="PM ATG 3 Bulanan"
                maxLength={150}
                required
              />
            </div>

            <div>
              <Label htmlFor="frequencyValue">Frekuensi</Label>
              <div className="flex gap-2">
                <Input
                  id="frequencyValue"
                  type="number"
                  min={1}
                  value={form.frequencyValue}
                  onChange={(e) => setForm({ ...form, frequencyValue: Number(e.target.value) })}
                  className="w-20"
                  required
                />
                <Select
                  value={form.frequencyUnit}
                  onChange={(e) => setForm({ ...form, frequencyUnit: e.target.value as PmProgramFormValues['frequencyUnit'] })}
                >
                  <option value="DAY">Hari</option>
                  <option value="WEEK">Minggu</option>
                  <option value="MONTH">Bulan</option>
                  <option value="YEAR">Tahun</option>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="vendorId">Vendor</Label>
              <Select id="vendorId" value={form.vendorId} onChange={(e) => setForm({ ...form, vendorId: e.target.value })} required>
                <option value="" disabled>
                  Pilih vendor...
                </option>
                {vendors?.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="startDate">Tanggal Mulai (acuan Periode 1)</Label>
              <Input
                id="startDate"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                required
              />
            </div>

            <div>
              <Label htmlFor="status">Status</Label>
              <Select
                id="status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as PmProgramFormValues['status'] })}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Select>
            </div>

            <div className="col-span-2">
              <Label htmlFor="remarks">Remarks</Label>
              <Input id="remarks" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} maxLength={500} />
            </div>
          </div>

          <div>
            <Label htmlFor="equipmentScopeMode">Mode Equipment</Label>
            <Select
              id="equipmentScopeMode"
              value={form.equipmentScopeMode}
              onChange={(e) =>
                setForm({ ...form, equipmentScopeMode: e.target.value as PmProgramFormValues['equipmentScopeMode'] })
              }
              disabled={isScopeModeLocked}
            >
              <option value="FULL">Equipment sama untuk semua Periode</option>
              <option value="PER_PERIOD">Equipment beda tiap Periode (rotasi tahunan)</option>
            </Select>
            <p className="mt-1 text-xs text-text-muted">
              {isScopeModeLocked
                ? 'Tidak bisa diubah lagi karena Program ini sudah memiliki Periode.'
                : form.equipmentScopeMode === 'PER_PERIOD'
                  ? 'Daftar equipment di bawah jadi "pool" master — equipment aktual tiap Periode dipilih terpisah saat Periode dibuat.'
                  : 'Daftar equipment di bawah otomatis dipakai sama untuk semua Periode, dan ikut disinkronkan kalau diubah di sini.'}
            </p>
          </div>

          {form.equipmentScopeMode === 'PER_PERIOD' && (
            <div className="grid grid-cols-2 gap-4 rounded-md border border-dashed border-border p-3">
              <div>
                <Label htmlFor="coverageStartYear">Tahun Mulai Cakupan</Label>
                <Input
                  id="coverageStartYear"
                  type="number"
                  min={2000}
                  max={2100}
                  value={form.coverageStartYear ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, coverageStartYear: e.target.value ? Number(e.target.value) : undefined })
                  }
                  placeholder="2024"
                  required
                />
              </div>
              <div>
                <Label htmlFor="coverageEndYear">Tahun Selesai Cakupan</Label>
                <Input
                  id="coverageEndYear"
                  type="number"
                  min={2000}
                  max={2100}
                  value={form.coverageEndYear ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, coverageEndYear: e.target.value ? Number(e.target.value) : undefined })
                  }
                  placeholder="2028"
                  required
                />
              </div>
              <p className="col-span-2 text-xs text-text-muted">
                Rentang tahun kontrak/kerja sama (mis. 2024-2028) — menentukan pilihan tahun yang tersedia di
                dashboard Cakupan Tahunan.
              </p>
            </div>
          )}

          <EquipmentPickerList
            label={form.equipmentScopeMode === 'PER_PERIOD' ? 'Pool Equipment (Master)' : 'Equipment yang Dicakup'}
            equipmentOptions={equipmentOptions}
            selectedIds={form.equipmentIds}
            onChange={(ids) => setForm((f) => ({ ...f, equipmentIds: ids }))}
          />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label>Checklist Item (opsional)</Label>
              <Button type="button" variant="outline" size="sm" onClick={addChecklistItem}>
                <Plus className="h-3.5 w-3.5" />
                Tambah Item
              </Button>
            </div>

            {!!activityTypes?.length && (
              <div className="mb-3 rounded-md border border-dashed border-border p-2.5">
                <p className="mb-1.5 text-xs font-medium text-text-muted">
                  Tambah massal — centang beberapa Activity Type sekaligus:
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {activityTypes.map((at) => (
                    <label key={at.id} className="flex cursor-pointer items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        checked={bulkActivityTypeIds.includes(at.id)}
                        onChange={() => toggleBulkActivityType(at.id)}
                        className="h-4 w-4 rounded border-border"
                      />
                      <span className="text-text">{at.name}</span>
                    </label>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={addBulkChecklistItems}
                  disabled={bulkActivityTypeIds.length === 0}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah yang Dipilih ({bulkActivityTypeIds.length})
                </Button>
              </div>
            )}

            {form.checklistItems.length === 0 && (
              <p className="rounded-md border border-dashed border-border p-3 text-sm text-text-muted">
                Belum ada checklist item.
              </p>
            )}
            <div className="space-y-2">
              {form.checklistItems.map((item, index) => (
                <div key={index} className="flex items-start gap-2">
                  <Select
                    value={item.activityTypeId}
                    onChange={(e) => updateChecklistItem(index, { activityTypeId: e.target.value })}
                    className="w-48"
                  >
                    <option value="" disabled>
                      Pilih activity...
                    </option>
                    {activityTypes?.map((at) => (
                      <option key={at.id} value={at.id}>
                        {at.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    value={item.description}
                    onChange={(e) => updateChecklistItem(index, { description: e.target.value })}
                    placeholder="Catatan tambahan (opsional)"
                    maxLength={255}
                  />
                  <Button type="button" variant="ghost" size="icon" onClick={() => removeChecklistItem(index)} aria-label="Hapus item checklist">
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </DialogFooter>
        </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

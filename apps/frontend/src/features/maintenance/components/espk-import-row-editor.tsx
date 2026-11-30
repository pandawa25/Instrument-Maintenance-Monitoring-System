import { useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { useEquipmentLookup, useTechniciansLookup } from '../hooks/use-maintenance-lookups';
import { useUpdateEspkImportRow } from '../hooks/use-maintenance-import';
import { FAILURE_CATEGORY_OPTIONS } from '../utils/failure';
import type { EspkImportBatchRow, FailureCategory } from '../types/maintenance.types';

interface Props {
  batchId: string;
  row: EspkImportBatchRow;
}

/**
 * Form inline untuk melengkapi equipment/teknisi/failure category — dipakai untuk baris ERROR
 * (field hard kosong, lihat early-return di bawah) MAUPUN baris WARNING (field ini saja yang
 * kosong, commit TETAP boleh dilakukan tanpa mengisi apa pun di sini — lihat desain 30 Nov 2026:
 * baris WARNING yang dibiarkan kosong akan tetap ter-commit dan ditandai "Perlu Review",
 * dilengkapi belakangan lewat edit biasa di halaman Corrective Maintenance). ESPK tidak pernah
 * menyediakan technicianId, dan tag number selalu lewat pencarian manual, exact match saja —
 * satu picker yang sama dipakai untuk SEMUA jenis ketidakcocokan Tag Number.
 */
export function EspkImportRowEditor({ batchId, row }: Props) {
  const { raw } = row;
  const { data: equipmentOptions } = useEquipmentLookup();
  const { data: technicians } = useTechniciansLookup();
  const updateMutation = useUpdateEspkImportRow(batchId);

  const [equipmentId, setEquipmentId] = useState(raw.equipmentId ?? '');
  const [technicianId, setTechnicianId] = useState(raw.technicianId ?? '');
  const [failureCategory, setFailureCategory] = useState<FailureCategory | ''>(raw.failureCategory ?? '');

  const needsEquipment = row.messages.some((m) => m.includes('Tag Number'));
  const needsTechnician = !raw.technicianId;
  const needsFailureCategory = !raw.failureCategory;
  const needsHardFix = !raw.maintenanceDate || !raw.problemDescription;

  async function handleSave() {
    const payload: Record<string, string> = {};
    if (equipmentId && equipmentId !== raw.equipmentId) payload.equipmentId = equipmentId;
    if (technicianId && technicianId !== raw.technicianId) payload.technicianId = technicianId;
    if (failureCategory && failureCategory !== raw.failureCategory) payload.failureCategory = failureCategory;
    if (Object.keys(payload).length === 0) return;
    await updateMutation.mutateAsync({ rowNumber: row.rowNumber, payload: payload as never });
  }

  if (needsHardFix) {
    // maintenanceDate (Issued Date) / problemDescription (Malfunction Report) kosong di file
    // sumber — tidak bisa dilengkapi lewat layar review ini, harus diperbaiki di file ESPK-nya.
    return (
      <p className="mt-1 text-xs text-danger">
        Baris ini tidak bisa diperbaiki di sini — perbaiki di file ESPK sumber (Issued Date / Malfunction Report
        kosong), lalu upload ulang.
      </p>
    );
  }

  return (
    <div className="mt-2 grid grid-cols-1 gap-2 rounded-md border border-border bg-surface-2/60 p-2 sm:grid-cols-4">
      {needsEquipment && (
        <div className="sm:col-span-2">
          <SearchableSelect
            value={equipmentId}
            onChange={setEquipmentId}
            options={(equipmentOptions ?? []).map((item) => ({ value: item.id, label: item.tagNumber, sublabel: item.service }))}
            placeholder={`Cari equipment utk "${raw.tagNumberRaw}"...`}
            searchPlaceholder="Cari tag number / service..."
            emptyText="Tidak ada equipment yang cocok."
          />
        </div>
      )}
      {needsTechnician && (
        <Select value={technicianId} onChange={(e) => setTechnicianId(e.target.value)}>
          <option value="">Pilih technician...</option>
          {technicians?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.fullName}
            </option>
          ))}
        </Select>
      )}
      {needsFailureCategory && (
        <Select value={failureCategory} onChange={(e) => setFailureCategory(e.target.value as FailureCategory)}>
          <option value="">Pilih failure category...</option>
          {FAILURE_CATEGORY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      )}
      <Button
        type="button"
        size="sm"
        className="sm:col-span-4 sm:w-auto sm:justify-self-start"
        onClick={handleSave}
        disabled={updateMutation.isPending}
      >
        <Save className="h-3.5 w-3.5" />
        {updateMutation.isPending ? 'Menyimpan...' : 'Simpan Baris Ini'}
      </Button>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAreasLookup, useInstrumentNames } from '@/features/equipment/hooks/use-equipment-lookups';
import type { EquipmentOption } from '../api/equipment-options.api';

interface Props {
  label: string;
  /** Daftar equipment yang BOLEH dipilih — caller yang menentukan (semua equipment aktif,
   *  atau sudah dipersempit ke pool Program tertentu untuk mode PER_PERIOD). */
  equipmentOptions: EquipmentOption[] | undefined;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

/**
 * Checkbox multi-select equipment dengan filter Area/Instrument Type + search + bulk
 * select/clear hasil filter. Dipakai di form PM Program (pool/equipment FULL) dan di
 * dialog Tambah Periode untuk Program mode PER_PERIOD (equipment picker per Periode) —
 * supaya UX filter-nya konsisten di kedua tempat tanpa duplikasi logic.
 */
export function EquipmentPickerList({ label, equipmentOptions, selectedIds, onChange }: Props) {
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('');
  const [instrumentNameFilter, setInstrumentNameFilter] = useState('');

  const { data: areas } = useAreasLookup();
  const { data: instrumentNames } = useInstrumentNames();

  const filteredEquipment = useMemo(() => {
    if (!equipmentOptions) return [];
    const q = search.trim().toLowerCase();
    return equipmentOptions.filter((eq) => {
      if (areaFilter && eq.areaId !== areaFilter) return false;
      if (instrumentNameFilter && eq.instrumentName.id !== instrumentNameFilter) return false;
      if (q && !eq.tagNumber.toLowerCase().includes(q) && !eq.service.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [equipmentOptions, search, areaFilter, instrumentNameFilter]);

  function toggle(id: string) {
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  }

  function selectAllFiltered() {
    const filteredIds = filteredEquipment.map((eq) => eq.id);
    onChange(Array.from(new Set([...selectedIds, ...filteredIds])));
  }

  function clearAllFiltered() {
    const filteredIds = new Set(filteredEquipment.map((eq) => eq.id));
    onChange(selectedIds.filter((id) => !filteredIds.has(id)));
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Label>
          {label} ({selectedIds.length} dipilih)
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} className="w-36" aria-label="Filter Area">
            <option value="">Semua Area</option>
            {areas?.map((area) => (
              <option key={area.id} value={area.id}>
                {area.areaCode}
              </option>
            ))}
          </Select>
          <Select
            value={instrumentNameFilter}
            onChange={(e) => setInstrumentNameFilter(e.target.value)}
            className="w-44"
            aria-label="Filter Instrument Type"
          >
            <option value="">Semua Instrument Type</option>
            {instrumentNames?.map((instr) => (
              <option key={instr.id} value={instr.id}>
                {instr.name}
              </option>
            ))}
          </Select>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tag number / service..."
            className="w-56"
          />
        </div>
      </div>
      <div className="mb-2 flex items-center justify-between text-xs text-text-muted">
        <span>{filteredEquipment.length} equipment cocok filter ini</span>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={selectAllFiltered} disabled={filteredEquipment.length === 0}>
            Pilih Semua (hasil filter)
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={clearAllFiltered} disabled={filteredEquipment.length === 0}>
            Batalkan Semua (hasil filter)
          </Button>
        </div>
      </div>
      <div className="max-h-48 overflow-y-auto rounded-md border border-border">
        {filteredEquipment.length === 0 && <p className="p-3 text-sm text-text-muted">Tidak ada equipment yang cocok.</p>}
        {filteredEquipment.map((eq) => (
          <label
            key={eq.id}
            className="flex cursor-pointer items-center gap-2 border-b border-border px-3 py-2 text-sm last:border-0 hover:bg-surface-2/60"
          >
            <input
              type="checkbox"
              checked={selectedIds.includes(eq.id)}
              onChange={() => toggle(eq.id)}
              className="h-4 w-4 rounded border-border"
            />
            <span className="font-mono text-xs text-text">{eq.tagNumber}</span>
            <span className="text-text-muted">— {eq.service}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

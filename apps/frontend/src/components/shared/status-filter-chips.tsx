import { cn } from '@/lib/utils';

// Pill/chip filter generik — dipakai bersama oleh Equipment, Maintenance, Area, dst untuk
// filter status yang bisa diklik langsung (bukan dropdown <Select>). Dibuat generic <T>
// supaya tiap modul tetap strongly-typed ke union status masing-masing (EquipmentStatus,
// AreaStatus, dst) tanpa duplikasi komponen seperti sebelumnya (equipment-status-tabs.tsx
// & maintenance-status-tabs.tsx punya markup yang nyaris identik).
//
// Versi sebelumnya (underline tab tipis, mirip Tailwind UI "Tabs with underline") terlalu
// mirip dengan elemen navigasi lain di halaman sehingga kurang terasa sebagai "filter aktif"
// — terutama di layar sempit. Versi pill ini (rounded-full, solid primary saat aktif) lebih
// kontras dan konsisten dengan pola badge/chip yang sudah dipakai di StatusBadge, sekaligus
// memberi target klik yang lebih besar (px-3.5 py-1.5 vs px-3 py-2.5 tapi area klik penuh
// bulat, bukan cuma garis bawah).
//
// `counts` opsional: modul yang sudah punya endpoint ringkasan per status (mis. Equipment,
// Maintenance) tampilkan counter bulat; modul yang belum (mis. Area, tidak ada endpoint
// count dari backend) cukup tampilkan chip tanpa counter — tidak memaksa tambah endpoint
// baru hanya demi UI ini.
interface ChipDef<T extends string> {
  value: T | '';
  label: string;
}

interface Props<T extends string> {
  tabs: ChipDef<T>[];
  value: T | '';
  /** Map value → jumlah. Key untuk tab "Semua" (value === '') adalah 'ALL'. Omit untuk sembunyikan counter. */
  counts?: Partial<Record<string, number>>;
  onChange: (value: T | '') => void;
  className?: string;
}

export function StatusFilterChips<T extends string>({ tabs, value, counts, onChange, className }: Props<T>) {
  return (
    <div className={cn('flex flex-wrap gap-2 border-b border-border p-4', className)}>
      {tabs.map((tab) => {
        const key = tab.value || 'ALL';
        const active = value === tab.value;
        const count = counts?.[key];
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(tab.value)}
            aria-pressed={active}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
              active
                ? 'border-primary bg-primary text-white shadow-sm'
                : 'border-border bg-surface text-text-muted hover:border-primary/50 hover:text-text',
            )}
          >
            {tab.label}
            {count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none',
                  active ? 'bg-white/20 text-white' : 'bg-surface-2 text-text-muted',
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import type { PaginationMeta } from '@/lib/types';

const DEFAULT_PAGE_SIZE_OPTIONS = [20, 25, 50, 100];

interface Props {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
  // Opsional — kalau diisi, muncul dropdown "Baris per halaman" (20/25/50/100).
  // Halaman yang belum butuh ganti ukuran halaman (mis. dialog kecil) cukup tidak mengisi ini.
  onLimitChange?: (limit: number) => void;
  pageSizeOptions?: number[];
}

export function Pagination({ meta, onPageChange, onLimitChange, pageSizeOptions }: Props) {
  const { page, totalPages, total, limit } = meta;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  // Selalu sertakan limit yang sedang aktif di pilihan, walau tidak ada di daftar default
  // (mis. dialog yang sebelumnya memakai limit 10).
  const sizeOptions = useMemo(() => {
    const base = pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS;
    return base.includes(limit) ? base : [...base, limit].sort((a, b) => a - b);
  }, [pageSizeOptions, limit]);

  return (
    <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Menampilkan {from}–{to} dari {total} data
        </span>
        {onLimitChange && (
          <label className="flex items-center gap-1.5 whitespace-nowrap">
            <span>Baris per halaman:</span>
            <Select
              value={String(limit)}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="h-8 w-[4.5rem] py-0 pr-6"
              aria-label="Jumlah baris per halaman"
            >
              {sizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
          title="Halaman sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="min-w-[70px] text-center">
          Hal {page} / {totalPages}
        </span>
        <Button
          variant="outline"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman berikutnya"
          title="Halaman berikutnya"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

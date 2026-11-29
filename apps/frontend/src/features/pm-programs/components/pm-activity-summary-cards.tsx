import type { LucideIcon } from 'lucide-react';
import { Clock, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { PmActivityStatusCounts } from '../types/pm-period.types';

interface CardDef {
  label: string;
  value: number;
  icon: LucideIcon;
  accent: string;
}

interface Props {
  counts: PmActivityStatusCounts | undefined;
  isLoading: boolean;
}

// 4 card status eksekusi — SENGAJA tidak ada card "Total" terpisah (total = jumlah
// ke-4 angka ini, juga sudah kelihatan di meta.total pagination tabel di bawahnya),
// konsisten dengan prinsip MVP "jangan terlalu kompleks di tahap awal". CANCELLED
// tetap ditampilkan (bukan disembunyikan) supaya user tahu ada eksekusi yang
// dibatalkan tanpa harus filter manual — lihat juga catatan CANCELLED di Fase 1.
export function PmActivitySummaryCards({ counts, isLoading }: Props) {
  const cards: CardDef[] = [
    { label: 'Pending', value: counts?.PENDING ?? 0, icon: Clock, accent: 'bg-text-muted/10 text-text-muted' },
    { label: 'In Progress', value: counts?.IN_PROGRESS ?? 0, icon: Loader2, accent: 'bg-secondary/10 text-secondary' },
    { label: 'Completed', value: counts?.COMPLETED ?? 0, icon: CheckCircle2, accent: 'bg-success/10 text-success' },
    { label: 'Cancelled', value: counts?.CANCELLED ?? 0, icon: XCircle, accent: 'bg-text-muted/10 text-text-muted' },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label} className="p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">{card.label}</span>
            <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', card.accent)}>
              <card.icon className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold tracking-tight text-text">
            {isLoading ? <span className="inline-block h-7 w-10 animate-pulse rounded bg-surface-2" /> : card.value}
          </div>
        </Card>
      ))}
    </div>
  );
}

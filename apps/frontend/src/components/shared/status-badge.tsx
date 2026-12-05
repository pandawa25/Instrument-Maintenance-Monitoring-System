import { cn } from '@/lib/utils';

// Warna TEKS badge pakai token *-badge-text (bukan text-success/text-warning/dst
// langsung) — lihat catatan panjang di index.css. Ringkasnya: warna teks di sini
// diukur kontrasnya terhadap tint badge-nya sendiri (bg-*/10, nyaris putih di mode
// terang), bukan terhadap surface/background biasa seperti pemakaian warna yang
// sama di tempat lain (ikon, dot, border) — jadi butuh lightness lebih gelap
// (mode terang) supaya lolos WCAG AA 4.5:1 (Risk #24, docs/roadmap.md). Background
// tint (bg-*/10) & border (border-*/30) TETAP pakai token asli — tidak ada masalah
// kontras di situ (bukan teks).
const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-success/10 text-success-badge-text border-success/30',
  INACTIVE: 'bg-text-muted/10 text-text-muted border-text-muted/30',
  STANDBY: 'bg-warning/10 text-warning-badge-text border-warning/30',
  OUT_OF_SERVICE: 'bg-danger/10 text-danger-badge-text border-danger/30',
  HIGH: 'bg-danger/10 text-danger-badge-text border-danger/30',
  MEDIUM: 'bg-warning/10 text-warning-badge-text border-warning/30',
  LOW: 'bg-success/10 text-success-badge-text border-success/30',
  OPEN: 'bg-danger/10 text-danger-badge-text border-danger/30',
  IN_PROGRESS: 'bg-secondary/10 text-secondary-badge-text border-secondary/30',
  WAITING_MATERIAL: 'bg-warning/10 text-warning-badge-text border-warning/30',
  COMPLETED: 'bg-success/10 text-success-badge-text border-success/30',
  CANCELLED: 'bg-text-muted/10 text-text-muted border-text-muted/30',
  SCHEDULED: 'bg-secondary/10 text-secondary-badge-text border-secondary/30',
  OVERDUE: 'bg-danger/10 text-danger-badge-text border-danger/30',
  PENDING: 'bg-text-muted/10 text-text-muted border-text-muted/30',
  OK: 'bg-success/10 text-success-badge-text border-success/30',
  NOT_OK: 'bg-danger/10 text-danger-badge-text border-danger/30',
  NA: 'bg-text-muted/10 text-text-muted border-text-muted/30',
  MAINTENANCE_USAGE: 'bg-danger/10 text-danger-badge-text border-danger/30',
  MAINTENANCE_RETURN: 'bg-success/10 text-success-badge-text border-success/30',
  RESTOCK: 'bg-success/10 text-success-badge-text border-success/30',
  STOCK_OUT: 'bg-danger/10 text-danger-badge-text border-danger/30',
  ADJUSTMENT: 'bg-warning/10 text-warning-badge-text border-warning/30',
  GOOD: 'bg-success/10 text-success-badge-text border-success/30',
  // ConditionStatus (Equipment.conditionStatus, terinspirasi NAMUR NE 107) — dipakai
  // badge Condition di List Instrument & drill-down Readiness Dashboard.
  MAINTENANCE_REQUIRED: 'bg-warning/10 text-warning-badge-text border-warning/30',
  OUT_OF_SPECIFICATION: 'bg-warning/10 text-warning-badge-text border-warning/30',
  // ReadinessCategory (Instrument Readiness Dashboard) — READY/STANDBY menumpang warna
  // EquipmentStatus (ACTIVE/STANDBY) yang sudah ada di atas, DEGRADED/DOWN baru.
  READY: 'bg-success/10 text-success-badge-text border-success/30',
  DEGRADED: 'bg-warning/10 text-warning-badge-text border-warning/30',
  DOWN: 'bg-danger/10 text-danger-badge-text border-danger/30',
  FAIR: 'bg-secondary/10 text-secondary-badge-text border-secondary/30',
  POOR: 'bg-warning/10 text-warning-badge-text border-warning/30',
  CRITICAL: 'bg-danger/10 text-danger-badge-text border-danger/30',
  INSUFFICIENT_DATA: 'bg-text-muted/10 text-text-muted border-text-muted/30',
  // WorkOrderLifecycleStage (modul Notification & Work Order) — diturunkan dari System Status ERP.
  CREATED: 'bg-text-muted/10 text-text-muted border-text-muted/30',
  RELEASED: 'bg-secondary/10 text-secondary-badge-text border-secondary/30',
  TECHNICALLY_COMPLETED: 'bg-warning/10 text-warning-badge-text border-warning/30',
  CLOSED: 'bg-success/10 text-success-badge-text border-success/30',
  // NotificationLifecycleStage (COMPLETED dipakai bareng WorkOrderLifecycleStage di atas,
  // sudah ada) — IN_PROCESS dipisah warnanya dari CREATED (WO) biar tidak dikira sama.
  IN_PROCESS: 'bg-secondary/10 text-secondary-badge-text border-secondary/30',
};

// Warna dot sama dengan warna teks badge-nya — dipetakan dari STATUS_STYLES (bukan
// daftar terpisah) supaya tidak bisa "nyasar" tidak sinkron kalau STATUS_STYLES berubah.
const DOT_COLOR: Record<string, string> = Object.fromEntries(
  Object.entries(STATUS_STYLES).map(([status, classes]) => {
    const textClass = classes.split(' ').find((c) => c.startsWith('text-')) ?? 'text-text-muted';
    return [status, textClass.replace('text-', 'bg-')];
  }),
);

interface StatusBadgeProps {
  value: string | null | undefined;
  /** Tampilkan dot bulat berwarna sebelum teks (mis. untuk tabel yang butuh scan cepat by-color). */
  dot?: boolean;
}

export function StatusBadge({ value, dot = false }: StatusBadgeProps) {
  // Defensive: kalau API belum dimigrate/di-deploy serentak dengan frontend (mis. field baru
  // belum ada di response lama), value bisa undefined/null sesaat — jangan sampai crash
  // seluruh halaman karena satu badge, tampilkan "-" saja.
  if (!value) {
    return (
      <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide bg-surface-2 text-text-muted border-border">
        -
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide',
        STATUS_STYLES[value] ?? 'bg-surface-2 text-text-muted border-border',
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_COLOR[value] ?? 'bg-text-muted')} />}
      {value.replace(/_/g, ' ')}
    </span>
  );
}

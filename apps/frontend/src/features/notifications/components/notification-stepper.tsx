import { FileClock, FileCheck2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  NOTIF_LIFECYCLE_LABEL,
  NOTIF_LIFECYCLE_ORDER,
  type NotificationLifecycleStage,
  type NotifStageCounts,
} from '../types/notification.types';

const STAGE_ICON: Record<NotificationLifecycleStage, typeof FileClock> = {
  IN_PROCESS: FileClock,
  COMPLETED: FileCheck2,
};

const STAGE_STYLE: Record<NotificationLifecycleStage, { bar: string; chipActive: string; icon: string; iconBg: string }> = {
  IN_PROCESS: { bar: 'bg-secondary', chipActive: 'border-secondary bg-secondary/10', icon: 'text-secondary', iconBg: 'bg-secondary/10' },
  COMPLETED: { bar: 'bg-success', chipActive: 'border-success bg-success/10', icon: 'text-success', iconBg: 'bg-success/10' },
};

interface Props {
  counts: NotifStageCounts | undefined;
  active: NotificationLifecycleStage | undefined;
  onToggle: (stage: NotificationLifecycleStage) => void;
}

// Versi 2-tahap dari LifecycleStepper (work-orders) — Notification ERP cuma punya "Dalam
// Proses" (NOPR) / "Selesai" (NOCO), beda dari Work Order yang 4 tahap. READ-ONLY sama
// seperti stepper Work Order: klik chip = filter list, bukan ubah data.
export function NotificationStepper({ counts, active, onToggle }: Props) {
  const total = NOTIF_LIFECYCLE_ORDER.reduce((sum, stage) => sum + (counts?.[stage] ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-2">
        {total === 0 ? (
          <div className="h-full w-full bg-surface-2" />
        ) : (
          NOTIF_LIFECYCLE_ORDER.map((stage) => {
            const count = counts?.[stage] ?? 0;
            if (count === 0) return null;
            return (
              <div
                key={stage}
                className={cn('h-full transition-all', STAGE_STYLE[stage].bar, active && active !== stage && 'opacity-30')}
                style={{ width: `${(count / total) * 100}%` }}
                title={`${NOTIF_LIFECYCLE_LABEL[stage]}: ${count}`}
              />
            );
          })
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {NOTIF_LIFECYCLE_ORDER.map((stage) => {
          const Icon = STAGE_ICON[stage];
          const isActive = active === stage;
          const count = counts?.[stage] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const style = STAGE_STYLE[stage];
          return (
            <button
              key={stage}
              type="button"
              onClick={() => onToggle(stage)}
              aria-pressed={isActive}
              className={cn(
                'flex items-center gap-3 rounded-lg border p-3 text-left transition-colors',
                isActive ? style.chipActive : 'border-border bg-surface hover:bg-surface-2/60',
              )}
            >
              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', style.iconBg)}>
                <Icon className={cn('h-4 w-4', style.icon)} />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-medium text-text-muted">{NOTIF_LIFECYCLE_LABEL[stage]}</span>
                <span className="flex items-baseline gap-1.5">
                  <span className="text-xl font-semibold text-text">{count}</span>
                  {total > 0 && <span className="text-[11px] text-text-muted">({pct}%)</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

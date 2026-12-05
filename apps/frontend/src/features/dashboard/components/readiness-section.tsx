import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '@/components/shared/status-badge';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { useDashboardReadiness } from '../hooks/use-dashboard';
import type { ReadinessCategory, ReadinessCounts } from '../types/dashboard.types';
import { dataRowProps } from '@/components/shared/data-row';

const SUMMARY_ORDER: { key: keyof ReadinessCounts; label: string; category: ReadinessCategory }[] = [
  { key: 'ready', label: 'Ready', category: 'READY' },
  { key: 'maintenanceRequired', label: 'Maintenance Required', category: 'MAINTENANCE_REQUIRED' },
  { key: 'degraded', label: 'Degraded', category: 'DEGRADED' },
  { key: 'down', label: 'Down', category: 'DOWN' },
  { key: 'standby', label: 'Standby', category: 'STANDBY' },
];

function zeroCounts(): ReadinessCounts {
  return { ready: 0, maintenanceRequired: 0, degraded: 0, down: 0, standby: 0 };
}

function fmtPercent(value: number | null): string {
  return value === null ? '—' : `${value}%`;
}

// Instrument Readiness Dashboard — snapshot kondisi SAAT INI per equipment (beda dari
// Instrument Health Index di tab yang sama yang berbasis histori MTTR/MTBF). Lihat
// DashboardService.getReadiness() (backend) untuk definisi tiap kategori.
export function ReadinessSection() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const { data, isLoading } = useDashboardReadiness();

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.items;
    return data.items.filter((i) => i.tagNumber.toLowerCase().includes(q) || i.service.toLowerCase().includes(q));
  }, [data, search]);

  const summary = data?.summary ?? { totalEquipment: 0, readinessPercent: null, ...zeroCounts() };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-text">Instrument Readiness</h3>
        <p className="text-xs text-text-muted">
          Status operasional SAAT INI — equipment mana yang siap pakai, perlu perhatian, atau sedang tidak bisa
          dioperasikan. Standby dikeluarkan dari perhitungan Readiness % (bukan representasi kegagalan).
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4">
          <span className="text-xs font-medium uppercase tracking-wide text-text-muted">Readiness</span>
          <div className="mt-2 text-2xl font-semibold text-primary">
            {isLoading ? (
              <span className="inline-block h-7 w-12 animate-pulse rounded bg-surface-2" />
            ) : (
              fmtPercent(summary.readinessPercent)
            )}
          </div>
        </Card>
        {SUMMARY_ORDER.map((s) => (
          <Card key={s.key} className="p-4">
            <span className="text-xs font-medium uppercase tracking-wide text-text-muted">{s.label}</span>
            <div className="mt-2 text-2xl font-semibold text-text">
              {isLoading ? <span className="inline-block h-7 w-8 animate-pulse rounded bg-surface-2" /> : summary[s.key]}
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <div className="border-b border-border px-4 py-3">
            <h4 className="text-sm font-semibold text-text">Readiness by Criticality</h4>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-muted">
                <th className="px-4 py-2 font-medium">Criticality</th>
                <th className="px-4 py-2 font-medium">Ready</th>
                <th className="px-4 py-2 font-medium">Perlu Perhatian</th>
                <th className="px-4 py-2 font-medium">Down</th>
                <th className="px-4 py-2 font-medium">Readiness</th>
              </tr>
            </thead>
            <tbody>
              {(data?.byCriticality ?? []).map((row) => (
                <tr key={row.criticality} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">
                    <StatusBadge value={row.criticality} />
                  </td>
                  <td className="px-4 py-2 text-text-muted">{row.ready}</td>
                  <td className="px-4 py-2 text-text-muted">{row.maintenanceRequired + row.degraded}</td>
                  <td className="px-4 py-2 text-text-muted">{row.down}</td>
                  <td className="px-4 py-2 font-medium text-text">{fmtPercent(row.readinessPercent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card>
          <div className="border-b border-border px-4 py-3">
            <h4 className="text-sm font-semibold text-text">Readiness by Area</h4>
          </div>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface-2">
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-muted">
                  <th className="px-4 py-2 font-medium">Area</th>
                  <th className="px-4 py-2 font-medium">Down</th>
                  <th className="px-4 py-2 font-medium">Readiness</th>
                </tr>
              </thead>
              <tbody>
                {(data?.byArea ?? []).map((row) => (
                  <tr key={row.areaCode} className="border-b border-border last:border-0">
                    <td className="px-4 py-2 font-mono text-xs text-text">
                      {row.areaCode} <span className="font-sans text-text-muted">— {row.areaName}</span>
                    </td>
                    <td className="px-4 py-2 text-text-muted">{row.down}</td>
                    <td className="px-4 py-2 font-medium text-text">{fmtPercent(row.readinessPercent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h4 className="text-sm font-semibold text-text">Instrument Belum Ready</h4>
            <p className="text-xs text-text-muted">Diurutkan: Down dulu, lalu Degraded/Maintenance Required.</p>
          </div>
          <Input className="h-8 w-48" placeholder="Cari Tag Number..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-text-muted">Memuat data...</div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-muted">
            {search.trim() ? 'Tidak ada instrument yang cocok.' : 'Semua equipment Ready — tidak ada yang perlu perhatian.'}
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface-2">
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-muted">
                  <th className="px-4 py-2 font-medium">Tag Number</th>
                  <th className="px-4 py-2 font-medium">Area</th>
                  <th className="px-4 py-2 font-medium">Criticality</th>
                  <th className="px-4 py-2 font-medium">Kategori</th>
                  <th className="px-4 py-2 font-medium">Alasan</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.equipmentId} {...dataRowProps(() => navigate(`/equipment/${item.equipmentId}`))}>
                    <td className="px-4 py-2 font-mono text-xs text-text">
                      {item.tagNumber} <span className="font-sans text-text-muted">— {item.service}</span>
                    </td>
                    <td className="px-4 py-2 text-text-muted">{item.areaCode}</td>
                    <td className="px-4 py-2">
                      <StatusBadge value={item.criticality} />
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge value={item.category} />
                    </td>
                    <td className="px-4 py-2 text-text-muted">{item.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

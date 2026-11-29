import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/card';
import type { TrendPoint } from '../types/dashboard.types';

export interface TrendSeriesDef {
  dataKey: string;
  label: string;
  color: string;
}

interface Props {
  title: string;
  /**
   * 1 series = tampilan lama (1 area polos, tanpa legend — tidak perlu karena
   * cuma 1 warna). >1 series = beberapa garis+gradient tumpuk dalam 1 chart yang
   * sama (mis. Corrective vs Preventive), lengkap dengan legend di bawah.
   */
  series: TrendSeriesDef[];
  data: Array<Record<string, number | string>> | undefined;
  isLoading: boolean;
}

function dayLabel(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

// Dipakai dari TrendPoint[] polos (1 series) jadi bentuk data generik yg dipakai
// chart ini (sekalian isi field `label` buat sumbu-X).
export function toSingleSeriesData(points: TrendPoint[]): Array<Record<string, number | string>> {
  return points.map((p) => ({ date: p.date, label: dayLabel(p.date), value: p.value }));
}

// "Grafik Performa" — tren harian metric yang sedang aktif (hasil klik kotak
// summary di atasnya). Area chart + gradient + dot per titik; mendukung 1 atau
// beberapa series tumpuk (mis. toggle "Semua" pada Aktivitas Maintenance yang
// pecah jadi garis Corrective + Preventive, bukan 1 garis gabungan).
export function TrendChart({ title, series, data, isLoading }: Props) {
  const showLegend = series.length > 1;

  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-semibold text-text">{title}</h3>
      {isLoading || !data ? (
        <div className="h-[280px] w-full animate-pulse rounded-lg bg-surface-2" />
      ) : data.length === 0 ? (
        <div className="flex h-[280px] items-center justify-center text-sm text-text-muted">Belum ada data.</div>
      ) : (
        <ResponsiveContainer width="100%" height={showLegend ? 300 : 280}>
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.dataKey} id={`trendFill-${s.dataKey}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 12, fill: 'hsl(var(--text-muted))' }}
              axisLine={{ stroke: 'hsl(var(--border))' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 12, fill: 'hsl(var(--text-muted))' }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: '1px solid hsl(var(--border))',
                fontSize: 12,
                background: 'hsl(var(--surface))',
                color: 'hsl(var(--text))',
              }}
              formatter={(value: number, name: string) => [value, series.find((s) => s.dataKey === name)?.label ?? name]}
            />
            {showLegend && (
              <Legend
                verticalAlign="bottom"
                align="left"
                iconType="circle"
                wrapperStyle={{ fontSize: 12, color: 'hsl(var(--text))', paddingTop: 12 }}
                formatter={(value: string) => series.find((s) => s.dataKey === value)?.label ?? value}
              />
            )}
            {series.map((s) => (
              <Area
                key={s.dataKey}
                type="monotone"
                dataKey={s.dataKey}
                name={s.dataKey}
                stroke={s.color}
                strokeWidth={2}
                fill={`url(#trendFill-${s.dataKey})`}
                dot={{ r: 3, fill: s.color, strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

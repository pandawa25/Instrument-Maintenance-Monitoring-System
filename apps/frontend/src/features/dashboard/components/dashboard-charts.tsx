import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from 'recharts';
import type {
  EquipmentByArea,
  EquipmentByCriticality,
  EquipmentByStatus,
  EquipmentByType,
  MaintenanceByArea,
  MaintenanceByFailureCategory,
  MaintenanceByMonth,
  PmCompliance,
} from '../types/dashboard.types';
import { useChartColors } from '../hooks/use-chart-colors';
import { Card } from '@/components/ui/card';
import { FAILURE_CATEGORY_LABEL } from '@/features/maintenance/utils/failure';

function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <h3 className="mb-3 text-sm font-semibold text-text">{title}</h3>
      {children}
    </Card>
  );
}

const TREND_SERIES_LABEL: Record<'correctiveCount' | 'preventiveCount', string> = {
  correctiveCount: 'Corrective',
  preventiveCount: 'Preventive',
};

export function MaintenanceTrendChart({ data, isLoading }: { data?: MaintenanceByMonth[]; isLoading: boolean }) {
  const colors = useChartColors();

  return (
    <ChartCard title="Corrective vs Preventive Maintenance per Bulan (12 Bulan Terakhir)">
      {isLoading || !data ? (
        <ChartSkeleton />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data.map((d) => ({ ...d, label: monthLabel(d.month) }))}>
            <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: colors['text-muted'] }} axisLine={{ stroke: colors.border }} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: colors['text-muted'] }} axisLine={false} tickLine={false} width={28} />
            <Tooltip
              contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }}
              formatter={(value: number, name: string) => [value, TREND_SERIES_LABEL[name as 'correctiveCount' | 'preventiveCount'] ?? name]}
            />
            <Legend
              wrapperStyle={{ fontSize: 12, color: colors.text }}
              formatter={(value: string) => TREND_SERIES_LABEL[value as 'correctiveCount' | 'preventiveCount'] ?? value}
            />
            <Line type="monotone" dataKey="correctiveCount" name="correctiveCount" stroke={colors.primary} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="preventiveCount" name="preventiveCount" stroke={colors.pm} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export function MaintenanceByAreaChart({ data, isLoading }: { data?: MaintenanceByArea[]; isLoading: boolean }) {
  const colors = useChartColors();
  const chartData = (data ?? []).slice(0, 10).map((d) => ({ ...d, label: d.areaCode }));

  return (
    <ChartCard title="Maintenance by Area (Corrective + Preventive)">
      {isLoading ? (
        <ChartSkeleton />
      ) : chartData.length === 0 ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={colors.border} horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: colors['text-muted'] }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="label"
              tick={{ fontSize: 12, fill: colors.text }}
              axisLine={false}
              tickLine={false}
              width={70}
            />
            <Tooltip
              contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }}
              formatter={(value: number, _name, item) => [value, item.payload.areaName]}
            />
            <Bar dataKey="count" fill={colors.secondary} radius={[0, 4, 4, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export function MaintenanceByCategoryChart({
  data,
  isLoading,
}: {
  data?: MaintenanceByFailureCategory[];
  isLoading: boolean;
}) {
  const colors = useChartColors();
  const chartData = (data ?? []).map((d) => ({ name: FAILURE_CATEGORY_LABEL[d.category] ?? d.category, value: d.count }));
  const total = chartData.reduce((sum, d) => sum + d.value, 0);

  return (
    <ChartCard title="Corrective Maintenance by Failure Category">
      {isLoading ? (
        <ChartSkeleton />
      ) : total === 0 ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
              {chartData.map((_, index) => (
                <Cell key={index} fill={colors.categoryPalette[index % colors.categoryPalette.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }} />
            <Legend wrapperStyle={{ fontSize: 12, color: colors.text }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export function PmComplianceChart({ data, isLoading }: { data?: PmCompliance; isLoading: boolean }) {
  const colors = useChartColors();
  const chartData = data
    ? [
        { name: 'Completed', value: data.completed, color: colors.success },
        { name: 'In Progress', value: data.inProgress, color: colors.secondary },
        { name: 'Pending (belum jatuh tempo)', value: data.pendingOnTime, color: colors.warning },
        { name: 'Overdue', value: data.overdue, color: colors.danger },
      ]
    : [];
  const total = chartData.reduce((sum, d) => sum + d.value, 0);

  return (
    <ChartCard title="PM Compliance">
      {isLoading ? (
        <ChartSkeleton />
      ) : total === 0 ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
              {chartData.map((entry, index) => (
                <Cell key={index} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }} />
            <Legend wrapperStyle={{ fontSize: 12, color: colors.text }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Active',
  STANDBY: 'Standby',
  OUT_OF_SERVICE: 'Out Of Service',
};

const CRITICALITY_LABEL: Record<string, string> = {
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
};

export function EquipmentByAreaChart({ data, isLoading }: { data?: EquipmentByArea[]; isLoading: boolean }) {
  const colors = useChartColors();
  const chartData = (data ?? []).slice(0, 10).map((d) => ({ ...d, label: d.areaCode }));

  return (
    <ChartCard title="Sebaran Equipment by Area">
      {isLoading ? (
        <ChartSkeleton />
      ) : chartData.length === 0 ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={colors.border} horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: colors['text-muted'] }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="label"
              tick={{ fontSize: 12, fill: colors.text }}
              axisLine={false}
              tickLine={false}
              width={70}
            />
            <Tooltip
              contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }}
              formatter={(value: number, _name, item) => [value, item.payload.areaName]}
            />
            <Bar dataKey="count" fill={colors.primary} radius={[0, 4, 4, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export function EquipmentByTypeChart({ data, isLoading }: { data?: EquipmentByType[]; isLoading: boolean }) {
  const colors = useChartColors();
  // Dibatasi top 10 — Instrument Type Master bisa sampai 15 entri, lebih dari itu
  // label jadi terlalu padat untuk horizontal bar chart.
  const chartData = (data ?? []).slice(0, 10).map((d) => ({ ...d, label: d.code }));

  return (
    <ChartCard title="Sebaran Equipment by Type">
      {isLoading ? (
        <ChartSkeleton />
      ) : chartData.length === 0 ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={colors.border} horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: colors['text-muted'] }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="label"
              tick={{ fontSize: 12, fill: colors.text }}
              axisLine={false}
              tickLine={false}
              width={70}
            />
            <Tooltip
              contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }}
              formatter={(value: number, _name, item) => [value, item.payload.name]}
            />
            <Bar dataKey="count" fill={colors.secondary} radius={[0, 4, 4, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export function EquipmentByStatusChart({ data, isLoading }: { data?: EquipmentByStatus[]; isLoading: boolean }) {
  const colors = useChartColors();
  const STATUS_COLOR: Record<string, string> = { ACTIVE: colors.success, STANDBY: colors.warning, OUT_OF_SERVICE: colors.danger };
  const chartData = (data ?? []).map((d) => ({ name: STATUS_LABEL[d.status] ?? d.status, value: d.count, color: STATUS_COLOR[d.status] ?? colors.primary }));
  const total = chartData.reduce((sum, d) => sum + d.value, 0);

  return (
    <ChartCard title="Sebaran Equipment by Status">
      {isLoading ? (
        <ChartSkeleton />
      ) : total === 0 ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
              {chartData.map((entry, index) => (
                <Cell key={index} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }} />
            <Legend wrapperStyle={{ fontSize: 12, color: colors.text }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

export function EquipmentByCriticalityChart({ data, isLoading }: { data?: EquipmentByCriticality[]; isLoading: boolean }) {
  const colors = useChartColors();
  const CRITICALITY_COLOR: Record<string, string> = { HIGH: colors.danger, MEDIUM: colors.warning, LOW: colors.success };
  const chartData = (data ?? []).map((d) => ({
    name: CRITICALITY_LABEL[d.criticality] ?? d.criticality,
    value: d.count,
    color: CRITICALITY_COLOR[d.criticality] ?? colors.primary,
  }));
  const total = chartData.reduce((sum, d) => sum + d.value, 0);

  return (
    <ChartCard title="Sebaran Equipment by Criticality">
      {isLoading ? (
        <ChartSkeleton />
      ) : total === 0 ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
              {chartData.map((entry, index) => (
                <Cell key={index} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 8, border: `1px solid ${colors.border}`, fontSize: 12, background: 'hsl(var(--surface))', color: 'hsl(var(--text))' }} />
            <Legend wrapperStyle={{ fontSize: 12, color: colors.text }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

function ChartSkeleton() {
  return <div className="h-[260px] w-full animate-pulse rounded-lg bg-surface-2" />;
}

function EmptyState() {
  return <div className="flex h-[260px] items-center justify-center text-sm text-text-muted">Belum ada data.</div>;
}

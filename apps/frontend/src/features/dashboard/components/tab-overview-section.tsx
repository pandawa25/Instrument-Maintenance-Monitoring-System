import { useEffect, useState } from 'react';
import { ClickableSummaryCards, type ClickableCardDef } from './clickable-summary-cards';
import { TrendChart, toSingleSeriesData, type TrendSeriesDef } from './trend-chart';
import { useDashboardTrend, useDashboardTrendBatch } from '../hooks/use-dashboard';
import { useChartColors } from '../hooks/use-chart-colors';
import { Tabs } from '@/components/ui/tabs';
import type { DateRange } from '../utils/date-range';
import type { TrendMetric, TrendPoint, TrendSource } from '../types/dashboard.types';

const SOURCE_TABS = [
  { value: 'all', label: 'Semua' },
  { value: 'corrective', label: 'Corrective' },
  { value: 'preventive', label: 'Preventive' },
];

interface Props {
  cards: ClickableCardDef[];
  chartTitle: string;
  range: DateRange;
  /**
   * Tampilkan toggle Semua/Corrective/Preventive di atas kotak summary — hanya
   * relevan untuk tab "Aktivitas Maintenance" (satu-satunya yang datanya gabungan
   * 2 sumber, CorrectiveMaintenance + PmPeriodExecution). Tab lain tidak perlu ini.
   */
  withSourceFilter?: boolean;
  /**
   * Controlled source (opsional) — dipakai DashboardPage utk tab "Aktivitas
   * Maintenance" supaya toggle ini juga ikut memfilter chart "Maintenance by Area"
   * yang dirender di luar komponen ini (lihat dashboard-page.tsx). Kalau tidak
   * diberikan, komponen ini pakai state internal sendiri (perilaku lama, dipakai
   * tab lain yang withSourceFilter-nya false).
   */
  source?: TrendSource;
  onSourceChange?: (source: TrendSource) => void;
}

// Gabungkan 2 TrendPoint[] (corrective & preventive) jadi 1 array data buat
// AreaChart 2-garis. Backend selalu zero-fill tiap hari pada rentang from..to
// terlepas dari `source`, jadi kedua array dijamin sama panjang & urutan
// tanggalnya — aman di-zip berdasarkan index.
function zipTrendSeries(corrective: TrendPoint[], preventive: TrendPoint[]) {
  return corrective.map((c, i) => ({
    date: c.date,
    label: new Date(`${c.date}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
    correctiveValue: c.value,
    preventiveValue: preventive[i]?.value ?? 0,
  }));
}

// Pola "kotak summary clickable + 1 grafik tren" yang dipakai di semua tab
// Dashboard — klik salah satu kotak mengganti metric yang digambar di
// TrendChart di bawahnya. Total tiap kotak & data chart metric aktif sama-sama
// diambil lewat endpoint /dashboard/trend (di-batch per tab lewat useQueries).
export function TabOverviewSection({ cards, chartTitle, range, withSourceFilter, source: controlledSource, onSourceChange }: Props) {
  const [activeMetric, setActiveMetric] = useState<TrendMetric>(cards[0].metric);
  const [internalSource, setInternalSource] = useState<TrendSource>('all');
  const source = controlledSource ?? internalSource;
  const setSource = onSourceChange ?? setInternalSource;
  const colors = useChartColors();

  // Kalau tab berganti (daftar cards berubah) dan metric aktif sebelumnya tidak
  // relevan lagi, reset ke kotak pertama tab ini.
  useEffect(() => {
    if (!cards.some((c) => c.metric === activeMetric)) {
      setActiveMetric(cards[0].metric);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  const metrics = cards.map((c) => c.metric);
  const results = useDashboardTrendBatch(metrics, range.from, range.to, withSourceFilter ? source : undefined);

  // Toggle "Semua" di tab Aktivitas Maintenance: jangan gabungkan CM+PM jadi 1
  // garis — pecah jadi 2 garis warna beda dalam 1 chart yang sama. Query
  // tambahan ini hanya aktif utk metric yang sedang aktif (bukan semua kotak).
  const showBreakdown = Boolean(withSourceFilter) && source === 'all';
  const correctiveTrend = useDashboardTrend(activeMetric, range.from, range.to, 'corrective', showBreakdown);
  const preventiveTrend = useDashboardTrend(activeMetric, range.from, range.to, 'preventive', showBreakdown);

  const values: Partial<Record<TrendMetric, number>> = {};
  let anyLoading = false;
  results.forEach((result, idx) => {
    const metric = metrics[idx];
    if (result.isLoading) anyLoading = true;
    if (result.data) {
      values[metric] = result.data.reduce((sum, point) => sum + point.value, 0);
    }
  });

  const activeIndex = metrics.indexOf(activeMetric);
  const activeResult = activeIndex >= 0 ? results[activeIndex] : undefined;
  const activeCard = cards.find((c) => c.metric === activeMetric) ?? cards[0];

  const sourceLabel = SOURCE_TABS.find((s) => s.value === source)?.label;
  const chartFullTitle =
    withSourceFilter && source !== 'all'
      ? `${chartTitle} — ${activeCard.label} (${sourceLabel})`
      : `${chartTitle} — ${activeCard.label}`;

  let chartSeries: TrendSeriesDef[];
  let chartData: Array<Record<string, number | string>> | undefined;
  let chartLoading: boolean;

  if (showBreakdown) {
    chartSeries = [
      { dataKey: 'correctiveValue', label: 'Corrective', color: colors.primary },
      { dataKey: 'preventiveValue', label: 'Preventive', color: colors.pm },
    ];
    chartData =
      correctiveTrend.data && preventiveTrend.data ? zipTrendSeries(correctiveTrend.data, preventiveTrend.data) : undefined;
    chartLoading = correctiveTrend.isLoading || preventiveTrend.isLoading;
  } else {
    // Warna ikut toggle sumber yang aktif: Preventive -> oranye (konsisten dgn garis
    // Preventive di breakdown "Semua"), Corrective/default (termasuk tab tanpa source
    // filter spt Equipment/Reliability/Work Order) -> biru (primary).
    const singleColor = withSourceFilter && source === 'preventive' ? colors.pm : colors.primary;
    chartSeries = [{ dataKey: 'value', label: activeCard.label, color: singleColor }];
    chartData = activeResult?.data ? toSingleSeriesData(activeResult.data) : undefined;
    chartLoading = activeResult?.isLoading ?? true;
  }

  return (
    <div className="space-y-4">
      <ClickableSummaryCards
        cards={cards}
        values={values}
        isLoading={anyLoading}
        activeMetric={activeMetric}
        onSelect={setActiveMetric}
      />
      {withSourceFilter && (
        <Tabs tabs={SOURCE_TABS} value={source} onChange={(v) => setSource(v as TrendSource)} className="w-fit" />
      )}
      <TrendChart title={chartFullTitle} series={chartSeries} data={chartData} isLoading={chartLoading} />
    </div>
  );
}

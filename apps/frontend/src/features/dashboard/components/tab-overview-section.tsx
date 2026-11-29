import { useEffect, useState } from 'react';
import { ClickableSummaryCards, type ClickableCardDef } from './clickable-summary-cards';
import { TrendChart } from './trend-chart';
import { useDashboardTrendBatch } from '../hooks/use-dashboard';
import { Tabs } from '@/components/ui/tabs';
import type { DateRange } from '../utils/date-range';
import type { TrendMetric, TrendSource } from '../types/dashboard.types';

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
}

// Pola "kotak summary clickable + 1 grafik tren" yang dipakai di semua tab
// Dashboard — klik salah satu kotak mengganti metric yang digambar di
// TrendChart di bawahnya. Total tiap kotak & data chart metric aktif sama-sama
// diambil lewat endpoint /dashboard/trend (di-batch per tab lewat useQueries).
export function TabOverviewSection({ cards, chartTitle, range, withSourceFilter }: Props) {
  const [activeMetric, setActiveMetric] = useState<TrendMetric>(cards[0].metric);
  const [source, setSource] = useState<TrendSource>('all');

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
      <TrendChart
        title={chartFullTitle}
        label={activeCard.label}
        data={activeResult?.data}
        isLoading={activeResult?.isLoading ?? true}
      />
    </div>
  );
}

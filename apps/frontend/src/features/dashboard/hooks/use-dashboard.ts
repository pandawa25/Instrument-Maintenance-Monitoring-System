import { useQueries, useQuery } from '@tanstack/react-query';
import {
  fetchDashboardCharts,
  fetchDashboardHealthIndex,
  fetchDashboardKpi,
  fetchDashboardReadiness,
  fetchDashboardRecent,
  fetchDashboardSummary,
  fetchDashboardTrend,
} from '../api/dashboard.api';
import type { TrendMetric, TrendSource } from '../types/dashboard.types';

// staleTime pendek — dashboard mestinya cukup up-to-date tiap dibuka, tapi tidak
// perlu refetch terus-menerus selagi dilihat.
const STALE_TIME = 60 * 1000;

export function useDashboardSummary() {
  return useQuery({ queryKey: ['dashboard', 'summary'], queryFn: fetchDashboardSummary, staleTime: STALE_TIME });
}

// `from`/`to` ikut DateRangePicker Dashboard, `source` ikut toggle Semua/Corrective/
// Preventive di tab Aktivitas Maintenance — lihat DashboardService.getCharts() untuk
// field mana saja yang benar-benar terpengaruh (PM Compliance & Sebaran Equipment TIDAK).
export function useDashboardCharts(from?: string, to?: string, source?: TrendSource) {
  return useQuery({
    queryKey: ['dashboard', 'charts', from, to, source],
    queryFn: () => fetchDashboardCharts(from, to, source),
    staleTime: STALE_TIME,
  });
}

export function useDashboardRecent() {
  return useQuery({ queryKey: ['dashboard', 'recent'], queryFn: fetchDashboardRecent, staleTime: STALE_TIME });
}

export function useDashboardKpi(months: number) {
  return useQuery({
    queryKey: ['dashboard', 'kpi', months],
    queryFn: () => fetchDashboardKpi(months),
    staleTime: STALE_TIME,
  });
}

export function useDashboardHealthIndex(months: number) {
  return useQuery({
    queryKey: ['dashboard', 'health-index', months],
    queryFn: () => fetchDashboardHealthIndex(months),
    staleTime: STALE_TIME,
  });
}

export function useDashboardReadiness() {
  return useQuery({
    queryKey: ['dashboard', 'readiness'],
    queryFn: fetchDashboardReadiness,
    staleTime: STALE_TIME,
  });
}

// Dipakai saat 1 kotak summary clickable diklik — ganti metric yang digambar di
// "Grafik Performa" tanpa fetch ulang seluruh kotak lain pada tab yang sama.
// `source` (Semua/Corrective/Preventive) ikut masuk query key supaya cache tidak
// ketukar antar toggle — diabaikan backend untuk metric non-maintenance_*.
export function useDashboardTrend(metric: TrendMetric, from: string, to: string, source?: TrendSource, enabled = true) {
  return useQuery({
    queryKey: ['dashboard', 'trend', metric, from, to, source],
    queryFn: () => fetchDashboardTrend(metric, from, to, source),
    staleTime: STALE_TIME,
    enabled,
  });
}

// Dipakai untuk mengisi angka di tiap kotak summary clickable sekaligus (1 tab = N
// metric) — tiap kotak tetap query terpisah (cache per metric kepakai ulang saat
// metric itu diklik jadi aktif) tapi di-trigger bareng lewat useQueries.
export function useDashboardTrendBatch(metrics: TrendMetric[], from: string, to: string, source?: TrendSource) {
  return useQueries({
    queries: metrics.map((metric) => ({
      queryKey: ['dashboard', 'trend', metric, from, to, source],
      queryFn: () => fetchDashboardTrend(metric, from, to, source),
      staleTime: STALE_TIME,
    })),
  });
}

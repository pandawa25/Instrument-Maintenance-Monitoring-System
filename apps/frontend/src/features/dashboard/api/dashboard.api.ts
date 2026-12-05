import { api } from '@/lib/axios';
import type {
  DashboardCharts,
  DashboardHealthIndex,
  DashboardKpi,
  DashboardReadiness,
  DashboardRecent,
  DashboardSummary,
  TrendMetric,
  TrendPoint,
  TrendSource,
} from '../types/dashboard.types';

// Endpoint ini mengembalikan objek biasa (bukan array), tapi tetap dibungkus
// {data: ...} oleh ResponseTransformInterceptor backend — jadi tetap perlu
// di-unwrap seperti endpoint dropdown lainnya (lihat catatan di vendors.api.ts).
export async function fetchDashboardSummary() {
  const { data } = await api.get<{ data: DashboardSummary }>('/dashboard/summary');
  return data.data;
}

export async function fetchDashboardCharts(from?: string, to?: string, source?: TrendSource) {
  const { data } = await api.get<{ data: DashboardCharts }>('/dashboard/charts', { params: { from, to, source } });
  return data.data;
}

export async function fetchDashboardRecent() {
  const { data } = await api.get<{ data: DashboardRecent }>('/dashboard/recent');
  return data.data;
}

export async function fetchDashboardKpi(months: number) {
  const { data } = await api.get<{ data: DashboardKpi }>('/dashboard/kpi', { params: { months } });
  return data.data;
}

export async function fetchDashboardHealthIndex(months: number) {
  const { data } = await api.get<{ data: DashboardHealthIndex }>('/dashboard/health-index', { params: { months } });
  return data.data;
}

export async function fetchDashboardTrend(metric: TrendMetric, from: string, to: string, source?: TrendSource) {
  const { data } = await api.get<{ data: TrendPoint[] }>('/dashboard/trend', { params: { metric, from, to, source } });
  return data.data;
}

export async function fetchDashboardReadiness() {
  const { data } = await api.get<{ data: DashboardReadiness }>('/dashboard/readiness');
  return data.data;
}

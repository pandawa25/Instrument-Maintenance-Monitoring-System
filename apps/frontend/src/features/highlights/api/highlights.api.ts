import { api } from '@/lib/axios';
import type { HighlightItem, ManualHighlight, ManualHighlightFormValues } from '../types/highlight.types';

export async function fetchHighlights() {
  const { data } = await api.get<{ data: HighlightItem[] }>('/highlights');
  return data.data;
}

export async function fetchManualHighlightById(id: string) {
  const { data } = await api.get<{ data: ManualHighlight }>(`/manual-highlights/${id}`);
  return data.data;
}

export async function createManualHighlight(payload: ManualHighlightFormValues) {
  const { data } = await api.post<{ data: ManualHighlight }>('/manual-highlights', payload);
  return data.data;
}

export async function updateManualHighlight(id: string, payload: Partial<ManualHighlightFormValues>) {
  const { data } = await api.patch<{ data: ManualHighlight }>(`/manual-highlights/${id}`, payload);
  return data.data;
}

export async function deleteManualHighlight(id: string) {
  await api.delete(`/manual-highlights/${id}`);
}

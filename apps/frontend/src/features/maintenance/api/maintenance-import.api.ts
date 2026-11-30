import { api } from '@/lib/axios';
import type { PaginatedResult } from '@/lib/types';
import type {
  EspkImportBatchRow,
  EspkImportCommitResult,
  EspkImportPreviewResult,
  EspkLastImportInfo,
  ImportRowSeverity,
  UpdateEspkImportRowPayload,
} from '../types/maintenance.types';

// Import ESPK (Corrective Maintenance) — mengikuti pola yang sama dengan
// work-orders/api/work-orders.api.ts (preview -> review/edit baris -> commit).

export async function previewEspkImport(file: File) {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post<{ data: EspkImportPreviewResult }>('/maintenance/import/preview', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data;
}

export async function fetchEspkImportBatch(batchId: string) {
  const { data } = await api.get<{ data: EspkImportPreviewResult }>(`/maintenance/import/${batchId}`);
  return data.data;
}

export async function fetchEspkImportRows(
  batchId: string,
  params: { severity?: ImportRowSeverity; page: number; limit: number },
) {
  const { data } = await api.get<PaginatedResult<EspkImportBatchRow>>(`/maintenance/import/${batchId}/rows`, { params });
  return data;
}

export async function updateEspkImportRow(batchId: string, rowNumber: number, payload: UpdateEspkImportRowPayload) {
  const { data } = await api.patch<{ data: EspkImportBatchRow }>(`/maintenance/import/${batchId}/rows/${rowNumber}`, payload);
  return data.data;
}

export async function commitEspkImport(batchId: string) {
  const { data } = await api.post<{ data: EspkImportCommitResult }>(`/maintenance/import/${batchId}/commit`);
  return data.data;
}

export async function fetchEspkLastImportInfo() {
  const { data } = await api.get<{ data: EspkLastImportInfo }>('/maintenance/last-import');
  return data.data;
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  commitEspkImport,
  fetchEspkImportBatch,
  fetchEspkImportRows,
  fetchEspkLastImportInfo,
  previewEspkImport,
  updateEspkImportRow,
} from '../api/maintenance-import.api';
import type { ImportRowSeverity, UpdateEspkImportRowPayload } from '../types/maintenance.types';

const MAINTENANCE_KEY = 'maintenance';
const IMPORT_ROWS_KEY = 'maintenance-import-rows';
const IMPORT_BATCH_KEY = 'maintenance-import-batch';

// Tahap 1 — belum mengubah data, tidak invalidate list maintenance.
export function usePreviewEspkImport() {
  return useMutation({
    mutationFn: (file: File) => previewEspkImport(file),
  });
}

export function useEspkImportBatch(batchId: string | null) {
  return useQuery({
    queryKey: [IMPORT_BATCH_KEY, batchId],
    queryFn: () => fetchEspkImportBatch(batchId as string),
    enabled: Boolean(batchId),
  });
}

export function useEspkImportRows(
  batchId: string | null,
  params: { severity?: ImportRowSeverity; page: number; limit: number },
) {
  return useQuery({
    queryKey: [IMPORT_ROWS_KEY, batchId, params],
    queryFn: () => fetchEspkImportRows(batchId as string, params),
    enabled: Boolean(batchId),
    placeholderData: (prev) => prev,
  });
}

// Lengkapi 1 baris ERROR (equipment/technician/failure category manual) — satu-satunya cara
// baris pindah dari ERROR ke OK. Invalidate baris & ringkasan batch supaya counter OK/ERROR
// di atas ikut ter-update begitu user selesai edit.
export function useUpdateEspkImportRow(batchId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rowNumber, payload }: { rowNumber: number; payload: UpdateEspkImportRowPayload }) =>
      updateEspkImportRow(batchId as string, rowNumber, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [IMPORT_ROWS_KEY, batchId] });
      queryClient.invalidateQueries({ queryKey: [IMPORT_BATCH_KEY, batchId] });
    },
  });
}

// Tahap 2 — baru di sini data Corrective Maintenance benar-benar ditulis.
export function useCommitEspkImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (batchId: string) => commitEspkImport(batchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [MAINTENANCE_KEY] });
      queryClient.invalidateQueries({ queryKey: [MAINTENANCE_KEY, 'last-import'] });
    },
  });
}

// Info "Data terakhir diupdate ..." + rentang tanggal — tampil di atas list.
export function useEspkLastImportInfo() {
  return useQuery({
    queryKey: [MAINTENANCE_KEY, 'last-import'],
    queryFn: fetchEspkLastImportInfo,
    staleTime: 60_000,
  });
}

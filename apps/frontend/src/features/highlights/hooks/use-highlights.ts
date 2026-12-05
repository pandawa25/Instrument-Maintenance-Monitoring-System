import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchHighlights,
  fetchManualHighlightById,
  createManualHighlight,
  updateManualHighlight,
  deleteManualHighlight,
} from '../api/highlights.api';
import type { ManualHighlightFormValues } from '../types/highlight.types';

const HIGHLIGHTS_KEY = 'highlights';

// staleTime pendek: daftar ini sering berubah (toggle bintang / auto-unhighlight saat
// status Done) dan dicek dari banyak tempat (3 modul lain invalidate queryKey ini juga,
// lihat useSetMaintenanceHighlighted dkk) — bukan data referensi yang jarang berubah.
export function useHighlights() {
  return useQuery({
    queryKey: [HIGHLIGHTS_KEY],
    queryFn: fetchHighlights,
    staleTime: 30_000,
  });
}

export function useManualHighlight(id: string | undefined) {
  return useQuery({
    queryKey: ['manual-highlight', id],
    queryFn: () => fetchManualHighlightById(id!),
    enabled: Boolean(id),
  });
}

export function useCreateManualHighlight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ManualHighlightFormValues) => createManualHighlight(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [HIGHLIGHTS_KEY] }),
  });
}

export function useUpdateManualHighlight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ManualHighlightFormValues> }) =>
      updateManualHighlight(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [HIGHLIGHTS_KEY] }),
  });
}

export function useDeleteManualHighlight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteManualHighlight(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [HIGHLIGHTS_KEY] }),
  });
}

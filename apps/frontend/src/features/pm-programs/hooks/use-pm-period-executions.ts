import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchPmPeriodExecutionById,
  fetchPmPeriodExecutions,
  fetchPmPeriodExecutionStatusCounts,
  setPmPeriodExecutionHighlighted,
  updatePmPeriodExecution,
} from '../api/pm-period-executions.api';
import type { PmActivityQueryParams, UpdatePmPeriodExecutionPayload } from '../types/pm-period.types';

const PM_EXECUTIONS_KEY = 'pm-period-executions';

// Halaman "Aktivitas PM" (list flat lintas program/vendor/periode) — key-nya sengaja
// beda segment ('list') dari usePmPeriodExecution di bawah ('detail', dipakai dialog
// edit hasil PM) supaya cache keduanya tidak tabrakan, tapi tetap ikut ter-invalidate
// bersama lewat invalidateQueries({ queryKey: [PM_EXECUTIONS_KEY] }) di mutation.
export function useAllPmPeriodExecutions(query: PmActivityQueryParams) {
  return useQuery({
    queryKey: [PM_EXECUTIONS_KEY, 'list', query],
    queryFn: () => fetchPmPeriodExecutions(query),
    placeholderData: (prev) => prev,
  });
}

/** Count per status untuk summary card — ikut filter search/area/vendor/program/tanggal (bukan status). */
export function usePmActivityStatusCounts(query: PmActivityQueryParams) {
  return useQuery({
    queryKey: [PM_EXECUTIONS_KEY, 'status-counts', query],
    queryFn: () => fetchPmPeriodExecutionStatusCounts(query),
  });
}

export function usePmPeriodExecution(id: string | undefined) {
  return useQuery({
    queryKey: [PM_EXECUTIONS_KEY, 'detail', id],
    queryFn: () => fetchPmPeriodExecutionById(id!),
    enabled: Boolean(id),
  });
}

export function useUpdatePmPeriodExecution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdatePmPeriodExecutionPayload }) =>
      updatePmPeriodExecution(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PM_EXECUTIONS_KEY] });
      queryClient.invalidateQueries({ queryKey: ['pm-periods'] });
    },
  });
}

/** Fitur Highlight Pekerjaan — tabel eksekusi di-render dari usePmPeriodDetail ('pm-periods'), bukan PM_EXECUTIONS_KEY. */
export function useSetPmPeriodExecutionHighlighted() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isHighlighted }: { id: string; isHighlighted: boolean }) =>
      setPmPeriodExecutionHighlighted(id, isHighlighted),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PM_EXECUTIONS_KEY] });
      queryClient.invalidateQueries({ queryKey: ['pm-periods'] });
      queryClient.invalidateQueries({ queryKey: ['highlights'] });
    },
  });
}

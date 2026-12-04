import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createPmProgram,
  deletePmProgram,
  fetchPmProgramById,
  fetchPmProgramCoverage,
  fetchPmPrograms,
  resyncPmProgramPeriods,
  updatePmProgram,
} from '../api/pm-programs.api';
import type { PmProgramFormValues, PmProgramQueryParams } from '../types/pm-program.types';

const PM_PROGRAMS_KEY = 'pm-programs';
// Query key dari feature pm-periods — diinvalidate juga di sini (bukan cuma dari modul
// pm-periods sendiri) supaya halaman Periode Detail yang sedang termount ikut ter-refresh
// begitu equipment Program berubah lewat dialog PM Program. Lihat use-pm-periods.ts.
const PM_PERIODS_KEY = 'pm-periods';

export function usePmProgramList(params: PmProgramQueryParams) {
  return useQuery({
    queryKey: [PM_PROGRAMS_KEY, 'list', params],
    queryFn: () => fetchPmPrograms(params),
    placeholderData: (prev) => prev,
  });
}

// Lookup ringan untuk filter dropdown "PM Program" di halaman Aktivitas PM — jumlah
// program realistisnya kecil (puluhan), jadi cukup pakai endpoint list yang sudah ada
// dengan limit besar, tanpa perlu endpoint /pm-programs/dropdown baru.
export function usePmProgramsLookup() {
  return useQuery({
    queryKey: [PM_PROGRAMS_KEY, 'lookup'],
    queryFn: () => fetchPmPrograms({ page: 1, limit: 100, status: 'ACTIVE', sortBy: 'name', sortOrder: 'asc' }),
    staleTime: 5 * 60 * 1000,
  });
}

export function usePmProgramDetail(id: string | undefined) {
  return useQuery({
    queryKey: [PM_PROGRAMS_KEY, 'detail', id],
    queryFn: () => fetchPmProgramById(id!),
    enabled: Boolean(id),
  });
}

export function useCreatePmProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: PmProgramFormValues) => createPmProgram(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PM_PROGRAMS_KEY] }),
  });
}

export function useUpdatePmProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<PmProgramFormValues> }) =>
      updatePmProgram(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PM_PROGRAMS_KEY] });
      // Equipment program bisa ikut mengubah PmPeriodExecution (auto-sync) -> halaman
      // Periode Detail yang sedang dibuka harus ikut refresh, bukan cuma daftar Program.
      queryClient.invalidateQueries({ queryKey: [PM_PERIODS_KEY] });
    },
  });
}

export function useDeletePmProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePmProgram(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PM_PROGRAMS_KEY] }),
  });
}

// enabled dikontrol caller — hanya relevan untuk Program mode PER_PERIOD (lihat
// pm-program-detail-page.tsx), tapi endpoint-nya sendiri generik untuk mode apapun.
export function usePmProgramCoverage(id: string | undefined, year: number, enabled: boolean) {
  return useQuery({
    queryKey: [PM_PROGRAMS_KEY, 'coverage', id, year],
    queryFn: () => fetchPmProgramCoverage(id!, year),
    enabled: Boolean(id) && enabled,
  });
}

export function useResyncPmProgramPeriods() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => resyncPmProgramPeriods(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [PM_PROGRAMS_KEY] });
      queryClient.invalidateQueries({ queryKey: [PM_PERIODS_KEY] });
    },
  });
}

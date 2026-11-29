import { api } from '@/lib/axios';
import type { PaginatedResult } from '@/lib/types';
import type {
  PmActivityListItem,
  PmActivityQueryParams,
  PmPeriodExecutionItem,
  UpdatePmPeriodExecutionPayload,
} from '../types/pm-period.types';

// List flat "Aktivitas PM" lintas program/vendor/periode (GET /pm-period-executions) —
// beda dari fetchPmPeriodExecutionById di bawah (GET /pm-period-executions/:id, detail 1 eksekusi).
export async function fetchPmPeriodExecutions(params: PmActivityQueryParams) {
  const { data } = await api.get<PaginatedResult<PmActivityListItem>>('/pm-period-executions', {
    params: {
      ...params,
      areaId: params.areaId || undefined,
      vendorId: params.vendorId || undefined,
      pmProgramId: params.pmProgramId || undefined,
      equipmentId: params.equipmentId || undefined,
      status: params.status || undefined,
      dateFrom: params.dateFrom || undefined,
      dateTo: params.dateTo || undefined,
    },
  });
  return data;
}

export async function fetchPmPeriodExecutionById(id: string) {
  const { data } = await api.get<{ data: PmPeriodExecutionItem }>(`/pm-period-executions/${id}`);
  return data.data;
}

export async function updatePmPeriodExecution(id: string, payload: UpdatePmPeriodExecutionPayload) {
  const { data } = await api.patch<{ data: PmPeriodExecutionItem }>(`/pm-period-executions/${id}`, payload);
  return data.data;
}

export async function setPmPeriodExecutionHighlighted(id: string, isHighlighted: boolean) {
  const { data } = await api.patch<{ data: PmPeriodExecutionItem }>(`/pm-period-executions/${id}/highlight`, {
    isHighlighted,
  });
  return data.data;
}

import { api } from '@/lib/axios';
import type { PaginatedResult } from '@/lib/types';
import type {
  ImportRowSeverity,
  Notification,
  NotifImportBatchRow,
  NotifImportCommitResult,
  NotifImportPreviewResult,
  NotificationLastImportInfo,
  NotificationQueryParams,
  NotifStageCounts,
} from '../types/notification.types';

function cleanParams(params: NotificationQueryParams) {
  return {
    ...params,
    equipmentId: params.equipmentId || undefined,
    areaId: params.areaId || undefined,
    lifecycleStage: params.lifecycleStage || undefined,
    dateFrom: params.dateFrom || undefined,
    dateTo: params.dateTo || undefined,
    withoutWorkOrderOnly: params.withoutWorkOrderOnly || undefined,
    unmatchedOnly: params.unmatchedOnly || undefined,
  };
}

export async function fetchNotifications(params: NotificationQueryParams) {
  const { data } = await api.get<PaginatedResult<Notification>>('/notifications', { params: cleanParams(params) });
  return data;
}

export async function fetchNotificationStageCounts(params: NotificationQueryParams) {
  const { data } = await api.get<{ data: NotifStageCounts }>('/notifications/stage-counts', { params: cleanParams(params) });
  return data.data;
}

export async function fetchNotificationById(id: string) {
  const { data } = await api.get<{ data: Notification }>(`/notifications/${id}`);
  return data.data;
}

export async function fetchNotificationLastImport() {
  const { data } = await api.get<{ data: NotificationLastImportInfo }>('/notifications/last-import');
  return data.data;
}

export async function fetchNotificationTypes() {
  const { data } = await api.get<{ data: string[] }>('/notifications/notif-types');
  return data.data;
}

// ---- Import (permission WORK_ORDER 'create' di backend — sama dgn import Work Order) ----

export async function previewNotificationImport(file: File) {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post<{ data: NotifImportPreviewResult }>('/notifications/import/preview', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data;
}

export async function fetchNotificationImportRows(
  batchId: string,
  params: { severity?: ImportRowSeverity; page: number; limit: number },
) {
  const { data } = await api.get<PaginatedResult<NotifImportBatchRow>>(`/notifications/import/${batchId}/rows`, { params });
  return data;
}

export async function commitNotificationImport(batchId: string) {
  const { data } = await api.post<{ data: NotifImportCommitResult }>(`/notifications/import/${batchId}/commit`);
  return data.data;
}

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  commitNotificationImport,
  fetchNotificationById,
  fetchNotificationImportRows,
  fetchNotificationLastImport,
  fetchNotifications,
  fetchNotificationStageCounts,
  fetchNotificationTypes,
  previewNotificationImport,
} from '../api/notifications.api';
import type { ImportRowSeverity, NotificationQueryParams } from '../types/notification.types';

const NOTIFICATION_KEY = 'notifications';

export function useNotificationList(params: NotificationQueryParams) {
  return useQuery({
    queryKey: [NOTIFICATION_KEY, params],
    queryFn: () => fetchNotifications(params),
    placeholderData: (prev) => prev,
  });
}

// Ikut filter yang sedang aktif (KECUALI lifecycleStage itu sendiri) — sama pola dengan
// useWorkOrderStageCounts, dipakai ringkasan jumlah per tahap di atas list.
export function useNotificationStageCounts(params: NotificationQueryParams) {
  return useQuery({
    queryKey: [NOTIFICATION_KEY, 'stage-counts', params],
    queryFn: () => fetchNotificationStageCounts(params),
    placeholderData: (prev) => prev,
  });
}

export function useNotificationById(id: string | undefined) {
  return useQuery({
    queryKey: [NOTIFICATION_KEY, id],
    queryFn: () => fetchNotificationById(id as string),
    enabled: Boolean(id),
  });
}

// Dropdown filter "Notif Type" — nilai distinct dari data yang sudah ter-import (sama pola
// useWorkOrderOrderTypes), jarang berubah jadi staleTime panjang.
export function useNotificationTypes() {
  return useQuery({
    queryKey: [NOTIFICATION_KEY, 'notif-types'],
    queryFn: fetchNotificationTypes,
    staleTime: 5 * 60_000,
  });
}

// Info batch import ERP COMMITTED terakhir — "Data terakhir diupdate ..." di atas list.
export function useNotificationLastImport() {
  return useQuery({
    queryKey: [NOTIFICATION_KEY, 'last-import'],
    queryFn: fetchNotificationLastImport,
    staleTime: 60_000,
  });
}

// Tahap 1 — belum mengubah data, tidak invalidate list.
export function usePreviewNotificationImport() {
  return useMutation({
    mutationFn: (file: File) => previewNotificationImport(file),
  });
}

export function useNotificationImportRows(
  batchId: string | null,
  params: { severity?: ImportRowSeverity; page: number; limit: number },
) {
  return useQuery({
    queryKey: ['notification-import-rows', batchId, params],
    queryFn: () => fetchNotificationImportRows(batchId as string, params),
    enabled: Boolean(batchId),
    placeholderData: (prev) => prev,
  });
}

// Tahap 2 — baru di sini data benar-benar berubah. Invalidate juga query Work Order karena
// commit di sini bisa mengubah status Notification yang ditampilkan di dialog detail WO.
export function useCommitNotificationImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (batchId: string) => commitNotificationImport(batchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [NOTIFICATION_KEY] });
      queryClient.invalidateQueries({ queryKey: ['work-orders'] });
    },
  });
}

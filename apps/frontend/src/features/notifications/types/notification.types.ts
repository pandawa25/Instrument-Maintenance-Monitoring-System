// Harus sinkron dengan NotificationLifecycleStage di apps/backend/prisma/schema.prisma.
// Cuma 2 tahap (beda dari WorkOrderLifecycleStage yang 4 tahap) — ERP Notification SAP PM
// memang cuma punya status "Dalam Proses" (NOPR) / "Selesai" (NOCO), lihat
// notification-matching.util.ts di backend utk detail derivasi dari System Status.
export type NotificationLifecycleStage = 'IN_PROCESS' | 'COMPLETED';

export const NOTIF_LIFECYCLE_LABEL: Record<NotificationLifecycleStage, string> = {
  IN_PROCESS: 'Dalam Proses',
  COMPLETED: 'Selesai',
};

export const NOTIF_LIFECYCLE_ORDER: NotificationLifecycleStage[] = ['IN_PROCESS', 'COMPLETED'];

export type NotifStageCounts = Record<NotificationLifecycleStage, number>;

// Entity Notification mandiri — ERP ternyata punya export TERPISAH dari Work Order (lihat
// catatan dual-source di schema.prisma backend). Status di sini (userStatus/systemStatus/
// lifecycleStage) MILIK Notification sendiri, independen dari status Work Order terkait.
export interface Notification {
  id: string;
  notificationNo: string;
  // true = baris ini cuma "stub" (dikenal lewat referensi notification_no di file Work
  // Order), belum pernah ter-import dari file Notification ERP-nya sendiri — description &
  // userStatus karena itu masih kosong. Dihitung di backend (NotificationsService), bukan di
  // sini — lihat catatan di sana.
  isIncomplete: boolean;
  notifType: string | null;
  notifDate: string | null;
  description: string | null;
  userStatus: string | null;
  systemStatus: string | null;
  lifecycleStage: NotificationLifecycleStage;
  reportedBy: string | null;
  priority: string | null;
  functionalLocation: string | null;
  equipmentId: string | null;
  equipmentTagRaw: string | null;
  equipment: {
    id: string;
    tagNumber: string;
    service: string;
    area: { id: string; areaCode: string; areaName: string };
  } | null;
  // Daftar Work Order yang sudah lahir dari notifikasi ini (bisa kosong — notifikasi masih
  // tahap proses, belum eskalasi jadi Work Order; itu valid, bukan data hilang).
  workOrders: {
    id: string;
    orderNo: string;
    lifecycleStage: string;
    userStatus: string | null;
    systemStatus: string | null;
  }[];
}

export interface NotificationQueryParams {
  page: number;
  limit: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  equipmentId?: string;
  areaId?: string;
  lifecycleStage?: NotificationLifecycleStage;
  notifType?: string;
  dateFrom?: string;
  dateTo?: string;
  withoutWorkOrderOnly?: boolean;
  unmatchedOnly?: boolean;
}

export interface NotificationLastImportInfo {
  committedAt: string | null;
  filename: string | null;
  totalRows: number | null;
  okRows: number | null;
  warningRows: number | null;
  errorRows: number | null;
}

export type ImportRowSeverity = 'OK' | 'WARNING' | 'ERROR';

export interface NotifImportPreviewResult {
  batchId: string;
  filename: string;
  totalRows: number;
  okRows: number;
  warningRows: number;
  errorRows: number;
  expiresAt: string;
  canCommit: boolean;
}

export interface NotifImportCommitResult {
  batchId: string;
  status: string;
  notificationCount: number;
  unmatchedCount: number;
  committedAt: string;
}

export interface NotifImportBatchRow {
  rowNumber: number;
  severity: ImportRowSeverity;
  messages: string[];
  raw: Record<string, unknown>;
}

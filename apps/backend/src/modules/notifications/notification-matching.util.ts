import { NotificationLifecycleStage } from '@prisma/client';

/**
 * Judul kolom PERSIS seperti export Notification SAP PM yang dianalisis (file
 * "Notif_03122026.xlsx", 26 kolom — BEDA dari export Work Order, lihat SAP_COLUMN_HEADERS
 * di work-order-matching.util.ts). Dicari lewat NAMA kolom di baris header (row 1), bukan
 * posisi tetap by-index — pola sama dgn WO import, tahan terhadap kolom yang sedikit
 * bergeser urutan tapi judulnya tetap sama. "Priority" muncul 2x di file sumber — diambil
 * kemunculan pertama (sama catatan "Description" di WO import).
 */
export const SAP_NOTIFICATION_COLUMN_HEADERS = {
  notifType: 'Notifictn type',
  notifDate: 'Notif.date',
  notification: 'Notification',
  userStatus: 'User status',
  systemStatus: 'System status',
  order: 'Order',
  description: 'Description',
  equipment: 'Equipment',
  functionalLocation: 'Functional Loc.',
  plant: 'MaintPlant',
  reportedBy: 'Reported by',
  priority: 'Priority',
  createdOn: 'Created on',
} as const;

/**
 * Token pertama System Status ERP -> tahap siklus Notification. Dari analisis seluruh baris
 * sample: token pertama selalu NOPR atau NOCO, KECUALI diprefix "DLFL" (flag "akan dihapus",
 * bukan tahap siklus — di-skip, ambil token SETELAHNYA). Suffix "ORAS" (Order ASsigned) di
 * token manapun SENGAJA tidak dipetakan di sini — itu bukan tahap siklus, melainkan flag
 * "sudah py Order" yang 100% berkorelasi dengan ada-tidaknya relasi workOrders[] (lihat
 * catatan di schema.prisma Notification.lifecycleStage), jadi cukup dibaca dari relasi.
 */
const LIFECYCLE_TOKEN_MAP: Record<string, NotificationLifecycleStage> = {
  NOPR: 'IN_PROCESS',
  NOCO: 'COMPLETED',
};

export function deriveNotificationLifecycleStage(systemStatus: string | undefined | null): {
  stage: NotificationLifecycleStage;
  recognized: boolean;
} {
  const tokens = systemStatus?.trim().split(/\s+/).map((t) => t.toUpperCase()) ?? [];
  // Skip prefix flag "DLFL" — bukan tahap siklus, lihat catatan di atas.
  const firstStageToken = tokens[0] === 'DLFL' ? tokens[1] : tokens[0];
  if (firstStageToken && firstStageToken in LIFECYCLE_TOKEN_MAP) {
    return { stage: LIFECYCLE_TOKEN_MAP[firstStageToken], recognized: true };
  }
  return { stage: 'IN_PROCESS', recognized: false };
}

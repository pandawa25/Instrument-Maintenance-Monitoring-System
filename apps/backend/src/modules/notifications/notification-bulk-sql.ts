/**
 * UPSERT massal untuk commit import Notification (26 kolom, export ERP TERPISAH dari Work
 * Order — lihat NotificationImportService). Pola sama persis dengan WORK_ORDER_UPSERT_SQL
 * (work-order-bulk-sql.ts) dan BULK_UPDATE_SQL equipment: SATU statement
 * `INSERT ... FROM jsonb_to_recordset($1) ... ON CONFLICT ... DO UPDATE`, ditarget ke
 * partial unique index case-insensitive yang sama dipakai constraint uniqueness
 * notification_no (lihat migration 20261103000000_work_order_notification).
 *
 * BEDA PENTING dgn NOTIFICATION_UPSERT_SQL di work-order-bulk-sql.ts (dipakai WorkOrderImportService
 * untuk stub): SQL di sini adalah SUMBER OTORITATIF field kaya (description/status/lifecycle/dst)
 * — DO UPDATE SET mencakup SEMUA field, karena export Notification ERP inilah yang punya data
 * itu (export Work Order tidak). Lihat catatan di schema.prisma model Notification.
 */

export interface NotificationFullUpsertInput {
  id: string;
  notificationNo: string;
  notifType?: string;
  notifDate?: string;
  description?: string;
  userStatus?: string;
  systemStatus?: string;
  lifecycleStage: string;
  reportedBy?: string;
  priority?: string;
  equipmentId?: string;
  equipmentTagRaw?: string;
  functionalLocation?: string;
  plant?: string;
  createdOnErp?: string;
  importBatchId: string;
}

export const NOTIFICATION_FULL_UPSERT_SQL = `
INSERT INTO notifications (
  id, notification_no, notif_type, notif_date, description, user_status, system_status,
  lifecycle_stage, reported_by, priority, equipment_id, equipment_tag_raw, functional_location,
  plant, created_on_erp, import_batch_id, created_at, updated_at
)
SELECT
  v.id, v.notification_no, v.notif_type, v.notif_date, v.description, v.user_status, v.system_status,
  v.lifecycle_stage::"NotificationLifecycleStage", v.reported_by, v.priority, v.equipment_id,
  v.equipment_tag_raw, v.functional_location, v.plant, v.created_on_erp, v.import_batch_id,
  (NOW() AT TIME ZONE 'UTC'), (NOW() AT TIME ZONE 'UTC')
FROM jsonb_to_recordset($1::jsonb) AS v(
  id uuid, notification_no text, notif_type text, notif_date date, description text,
  user_status text, system_status text, lifecycle_stage text, reported_by text, priority text,
  equipment_id uuid, equipment_tag_raw text, functional_location text, plant text,
  created_on_erp date, import_batch_id uuid
)
ON CONFLICT (UPPER(notification_no)) WHERE deleted_at IS NULL
DO UPDATE SET
  notif_type = EXCLUDED.notif_type,
  notif_date = EXCLUDED.notif_date,
  description = EXCLUDED.description,
  user_status = EXCLUDED.user_status,
  system_status = EXCLUDED.system_status,
  lifecycle_stage = EXCLUDED.lifecycle_stage,
  reported_by = EXCLUDED.reported_by,
  priority = EXCLUDED.priority,
  equipment_id = EXCLUDED.equipment_id,
  equipment_tag_raw = EXCLUDED.equipment_tag_raw,
  functional_location = EXCLUDED.functional_location,
  plant = EXCLUDED.plant,
  created_on_erp = EXCLUDED.created_on_erp,
  import_batch_id = EXCLUDED.import_batch_id,
  updated_at = (NOW() AT TIME ZONE 'UTC')
RETURNING id, (equipment_id IS NULL) AS unmatched
`;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export function buildNotificationFullUpsertParams(inputs: NotificationFullUpsertInput[], chunkSize = 500): string[] {
  return chunk(inputs, chunkSize).map((slice) =>
    JSON.stringify(
      slice.map((i) => ({
        id: i.id,
        notification_no: i.notificationNo,
        notif_type: i.notifType ?? null,
        notif_date: i.notifDate ?? null,
        description: i.description ?? null,
        user_status: i.userStatus ?? null,
        system_status: i.systemStatus ?? null,
        lifecycle_stage: i.lifecycleStage,
        reported_by: i.reportedBy ?? null,
        priority: i.priority ?? null,
        equipment_id: i.equipmentId ?? null,
        equipment_tag_raw: i.equipmentTagRaw ?? null,
        functional_location: i.functionalLocation ?? null,
        plant: i.plant ?? null,
        created_on_erp: i.createdOnErp ?? null,
        import_batch_id: i.importBatchId,
      })),
    ),
  );
}

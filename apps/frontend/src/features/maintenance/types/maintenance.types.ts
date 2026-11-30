export type FailureCategory =
  | 'INSTRUMENT'
  | 'ELECTRICAL'
  | 'MECHANICAL'
  | 'COMMUNICATION'
  | 'CONFIGURATION'
  | 'CALIBRATION'
  | 'PROCESS'
  | 'CONTROL_SYSTEM'
  | 'UTILITY'
  | 'OTHER';

export type FailureMode =
  | 'NO_OUTPUT'
  | 'ERRATIC'
  | 'DRIFT'
  | 'STUCK'
  | 'LEAKAGE'
  | 'PLUGGED'
  | 'SPURIOUS'
  | 'COMMUNICATION_LOSS'
  | 'POWER_SUPPLY_FAULT'
  | 'SHORT_OPEN_CIRCUIT'
  | 'GROUNDING_FAULT'
  | 'OVERHEATING'
  | 'EMI_INTERFERENCE'
  | 'IO_CPU_FAULT'
  | 'SOFTWARE_LOGIC_ERROR'
  | 'WEAR_CORROSION'
  | 'OTHER';

export type MaintenanceStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_MATERIAL' | 'COMPLETED' | 'CANCELLED';

// Reuse skala yang sama dengan Equipment.criticality (HIGH/MEDIUM/LOW).
export type MaintenancePriority = 'HIGH' | 'MEDIUM' | 'LOW';

export interface EquipmentRef {
  id: string;
  tagNumber: string;
  service: string;
}

export interface AreaRef {
  id: string;
  areaCode: string;
  areaName: string;
}

export interface TechnicianRef {
  id: string;
  fullName: string;
}

export interface SparePartRef {
  id: string;
  kimap: string;
  name: string;
  unit: string;
}

export interface MaintenanceMaterial {
  id: string;
  quantity: string | number;
  remarks: string | null;
  sparePart: SparePartRef;
}

export interface Maintenance {
  id: string;
  // Nullable — data lama (sebelum field ini ada) belum punya nomor e-SPK asli, lihat
  // catatan di schema.prisma. Record baru selalu diisi (wajib di form create).
  spkNumber: string | null;
  maintenanceDate: string;
  // Nullable sejak fitur "Perlu Review" (hasil Import ESPK yang belum lengkap tetap di-commit,
  // lihat needsReview di bawah) — record input manual lewat form selalu lengkap.
  equipment: EquipmentRef | null;
  // Tag Number asli dari file ESPK — HANYA terisi kalau equipment di atas masih null (belum
  // dihubungkan). Fallback tampilan supaya kolom Tag Number tidak kosong untuk baris Perlu Review.
  importedTagNumberRaw: string | null;
  area: AreaRef | null;
  failureCategory: FailureCategory | null;
  failureMode: FailureMode | null;
  problemDescription: string;
  rootCause: string | null;
  actionTaken: string | null;
  downtimeHours: string | number | null;
  technician: TechnicianRef | null;
  additionalTechnicians: TechnicianRef[];
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  /** true = equipment/teknisi/failure category belum lengkap — hasil Import ESPK, perlu dilengkapi. */
  needsReview: boolean;
  isHighlighted: boolean;
  completionDate: string | null;
  createdBy: TechnicianRef;
  remarks: string | null;
  needsSparePart: boolean;
  materials: MaintenanceMaterial[];
  notificationNumber: string | null;
  notificationDate: string | null;
  notificationStatus: string | null;
  workOrderNumber: string | null;
  workOrderDate: string | null;
  workOrderStatus: string | null;
  // Link opsional ke modul Notification & Work Order (hasil import ERP) — field manual di
  // atas TETAP independen, dipakai sebagai fallback kalau WO resmi belum ter-import.
  workOrder: { id: string; orderNo: string; lifecycleStage: string; notification: { notificationNo: string } | null } | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialFormItem {
  sparePartId: string;
  quantity: number | string;
  remarks?: string;
}

export interface MaintenanceFormValues {
  spkNumber: string;
  maintenanceDate: string;
  equipmentId: string;
  /** '' = belum dipilih (form baru) — wajib dipilih sebelum submit. */
  failureCategory: FailureCategory | '';
  /** '' = tidak diisi; saat edit dikirim null supaya nilai lama terhapus. */
  failureMode?: FailureMode | '' | null;
  problemDescription: string;
  rootCause?: string;
  actionTaken?: string;
  downtimeHours?: number | string;
  technicianId: string;
  additionalTechnicianIds: string[];
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  completionDate?: string;
  remarks?: string;
  needsSparePart: boolean;
  materials: MaterialFormItem[];
  notificationNumber?: string;
  notificationDate?: string;
  notificationStatus?: string;
  workOrderNumber?: string;
  workOrderDate?: string;
  workOrderStatus?: string;
  /** Link opsional ke modul Notification & Work Order (hasil import ERP) — lihat Maintenance.workOrder. */
  workOrderId?: string;
}

export interface MaintenanceQueryParams {
  page: number;
  limit: number;
  search?: string;
  areaId?: string | '';
  equipmentId?: string | '';
  status?: MaintenanceStatus | '';
  priority?: MaintenancePriority | '';
  dateFrom?: string;
  dateTo?: string;
  /** Kolom yang dipakai dateFrom/dateTo: tanggal mulai (default) atau tanggal selesai. */
  dateField?: 'maintenanceDate' | 'completionDate';
  /** Kolom sorting tabel — harus ada di whitelist SORTABLE_FIELDS backend (lihat maintenance.repository.ts). */
  sortBy?: MaintenanceSortableField;
  sortOrder?: 'asc' | 'desc';
  /** true = hanya baris "Perlu Review" (equipment/teknisi/failure category belum lengkap). */
  needsReviewOnly?: boolean;
}

/** Kolom yang boleh dipakai untuk sort — harus sinkron dengan SORTABLE_FIELDS di backend. */
export type MaintenanceSortableField =
  | 'spkNumber'
  | 'maintenanceDate'
  | 'failureCategory'
  | 'priority'
  | 'status'
  | 'completionDate'
  | 'createdAt'
  | 'updatedAt';

export interface MaintenanceKpiSummary {
  openCount: number;
  overdueCount: number;
  waitingMaterialCount: number;
  waitingMaterialStuckCount: number;
  completedThisMonth: number;
  completedTrendPct: number;
  totalThisMonth: number;
  totalTrendPct: number;
}

export type MaintenanceStatusCounts = Record<'ALL' | MaintenanceStatus, number>;

// ---- Import ESPK (bulk import dari export sistem e-SPK eksternal "Draft SPK") ----

export type ImportRowSeverity = 'OK' | 'WARNING' | 'ERROR';

export interface EspkImportPreviewResult {
  batchId: string;
  filename: string;
  totalRows: number;
  okRows: number;
  warningRows: number;
  errorRows: number;
  // Di antara okRows, berapa yang nomor ESPK-nya sudah ada di sistem — dilewati otomatis saat commit.
  skippedRows: number;
  expiresAt: string;
  canCommit: boolean;
}

export interface EspkImportCommitResult {
  batchId: string;
  status: string;
  insertedCount: number;
  skippedCount: number;
  committedAt: string;
}

// Bentuk `raw` persis payload backend (lihat EspkRowPayload di maintenance-import.service.ts) —
// gabungan data mentah ESPK (read-only) + hasil resolve yang bisa diedit lewat PATCH.
export interface EspkImportRowRaw {
  sourceRowNumber: number;
  subIndex: number;
  subTotal: number;
  spkNumber: string;
  area: string;
  unit: string;
  tagNumberRaw: string;
  priorityEspk: string;
  priority: MaintenancePriority;
  statusEspk: string;
  status: MaintenanceStatus;
  problemDescription: string | null;
  actionTaken: string | null;
  maintenanceDate: string | null;
  completionDate: string | null;
  reportedBy: string | null;
  sikaNumber: string | null;
  isDuplicate: boolean;
  equipmentId: string | null;
  equipmentTagMatched: string | null;
  technicianId: string | null;
  technicianNameMatched: string | null;
  failureCategory: FailureCategory | null;
  failureMode: FailureMode | null;
  missingFields: string[];
}

export interface EspkImportBatchRow {
  rowNumber: number;
  severity: ImportRowSeverity;
  messages: string[];
  raw: EspkImportRowRaw;
}

export interface UpdateEspkImportRowPayload {
  equipmentId?: string;
  technicianId?: string;
  failureCategory?: FailureCategory;
  failureMode?: FailureMode;
}

// Info "Data terakhir diupdate ..." + rentang tanggal data, di atas list Corrective Maintenance —
// semua field null kalau belum pernah ada Import ESPK yang commit.
export interface EspkLastImportInfo {
  committedAt: string | null;
  filename: string | null;
  insertedCount: number | null;
  dateFrom: string | null;
  dateTo: string | null;
}

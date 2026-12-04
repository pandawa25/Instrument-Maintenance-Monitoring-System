export type PmPeriodStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
export type PmExecutionStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type PmExecutionResult = 'OK' | 'NOT_OK';
export type PmChecklistResult = 'OK' | 'NOT_OK' | 'NA';

export interface PmPeriodListItem {
  id: string;
  periodNumber: number;
  plannedDate: string;
  remarks: string | null;
  totalEquipment: number;
  completedEquipment: number;
  cancelledEquipment: number;
  status: PmPeriodStatus;
  createdAt: string;
}

export interface PmChecklistResultItem {
  id: string;
  activityTypeName: string;
  description: string | null;
  result: PmChecklistResult;
  notes: string | null;
  sortOrder: number;
}

export interface PmPeriodExecutionEquipmentRef {
  id: string;
  tagNumber: string;
  service: string;
}

export interface PmPeriodExecutionItem {
  id: string;
  equipment: PmPeriodExecutionEquipmentRef;
  executionDate: string | null;
  result: PmExecutionResult | null;
  findings: string | null;
  actionTaken: string | null;
  vendorPersonnel: string | null;
  remarks: string | null;
  status: PmExecutionStatus;
  isHighlighted: boolean;
  workOrderNumber: string | null;
  workOrderDate: string | null;
  workOrderStatus: string | null;
  checklistResults: PmChecklistResultItem[];
}

export interface PmPeriodDetail {
  id: string;
  pmProgramId: string;
  periodNumber: number;
  plannedDate: string;
  remarks: string | null;
  totalEquipment: number;
  completedEquipment: number;
  cancelledEquipment: number;
  status: PmPeriodStatus;
  executions: PmPeriodExecutionItem[];
  createdAt: string;
}

export interface CreatePmPeriodPayload {
  /** Kosongkan untuk nomor otomatis (terbesar + 1). */
  periodNumber?: number;
  plannedDate: string;
  remarks?: string;
  /** Wajib untuk Program mode PER_PERIOD — subset equipment dari pool Program khusus Periode ini. */
  equipmentIds?: string[];
}

export interface UpdatePmPeriodExecutionPayload {
  executionDate?: string;
  result?: PmExecutionResult;
  findings?: string;
  actionTaken?: string;
  vendorPersonnel?: string;
  remarks?: string;
  status?: PmExecutionStatus;
  workOrderNumber?: string;
  workOrderDate?: string;
  workOrderStatus?: string;
  checklistResults?: { id: string; result: PmChecklistResult; notes?: string }[];
}

// === "Aktivitas PM" — list flat lintas program/vendor/periode (Fase 2/3) ===

export interface PmActivityAreaRef {
  id: string;
  areaCode: string;
  areaName: string;
}

export interface PmActivityEquipmentRef {
  id: string;
  tagNumber: string;
  service: string;
  area: PmActivityAreaRef;
}

export interface PmActivityPeriodRef {
  id: string;
  periodNumber: number;
  plannedDate: string;
}

export interface PmActivityProgramRef {
  id: string;
  name: string;
}

export interface PmActivityVendorRef {
  id: string;
  name: string;
}

export interface PmActivityListItem {
  id: string;
  equipment: PmActivityEquipmentRef;
  pmPeriod: PmActivityPeriodRef;
  pmProgram: PmActivityProgramRef;
  vendor: PmActivityVendorRef;
  executionDate: string | null;
  result: PmExecutionResult | null;
  vendorPersonnel: string | null;
  status: PmExecutionStatus;
  isHighlighted: boolean;
}

export type PmActivityDateField = 'plannedDate' | 'executionDate';
export type PmActivitySortableField = PmActivityDateField;

/** Count per status untuk summary card halaman Aktivitas PM — lihat GET /pm-period-executions/status-counts. */
export type PmActivityStatusCounts = Record<'ALL' | PmExecutionStatus, number>;

export interface PmActivityQueryParams {
  page: number;
  limit: number;
  search?: string;
  areaId?: string | '';
  vendorId?: string | '';
  pmProgramId?: string | '';
  equipmentId?: string | '';
  status?: PmExecutionStatus | '';
  dateFrom?: string;
  dateTo?: string;
  /** Kolom yang dipakai dateFrom/dateTo: tanggal rencana periode (default) atau tanggal eksekusi aktual. */
  dateField?: PmActivityDateField;
  sortBy?: PmActivitySortableField;
  sortOrder?: 'asc' | 'desc';
}

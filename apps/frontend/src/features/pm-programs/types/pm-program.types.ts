export type PmFrequencyUnit = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';
export type PmProgramStatus = 'ACTIVE' | 'INACTIVE';
// FULL = equipment Program sama untuk semua Periode (perilaku lama, default).
// PER_PERIOD = equipment Program jadi pool master; tiap Periode pilih subset sendiri.
export type PmEquipmentScopeMode = 'FULL' | 'PER_PERIOD';

export interface PmProgramVendorRef {
  id: string;
  name: string;
}

export interface PmProgramEquipmentInstrumentName {
  id: string;
  code: string;
  name: string;
}

export interface PmProgramEquipmentRef {
  id: string;
  tagNumber: string;
  service: string;
  areaCode: string;
  instrumentName: PmProgramEquipmentInstrumentName;
}

export interface PmProgramActivityTypeRef {
  id: string;
  code: string;
  name: string;
}

export interface PmProgramChecklistItem {
  id: string;
  activityType: PmProgramActivityTypeRef;
  description: string | null;
  sortOrder: number;
}

export interface PmProgramListItem {
  id: string;
  name: string;
  frequencyValue: number;
  frequencyUnit: PmFrequencyUnit;
  vendor: PmProgramVendorRef;
  startDate: string;
  status: PmProgramStatus;
  remarks: string | null;
  equipmentScopeMode: PmEquipmentScopeMode;
  coverageStartYear: number | null;
  coverageEndYear: number | null;
  totalEquipment: number;
  totalPeriod: number;
  createdAt: string;
  updatedAt: string;
}

export interface PmProgramDetail {
  id: string;
  name: string;
  frequencyValue: number;
  frequencyUnit: PmFrequencyUnit;
  vendor: PmProgramVendorRef;
  startDate: string;
  status: PmProgramStatus;
  remarks: string | null;
  equipmentScopeMode: PmEquipmentScopeMode;
  coverageStartYear: number | null;
  coverageEndYear: number | null;
  totalPeriod: number;
  equipment: PmProgramEquipmentRef[];
  checklistItems: PmProgramChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PmChecklistItemFormValue {
  activityTypeId: string;
  description?: string;
  sortOrder?: number;
}

export interface PmProgramFormValues {
  name: string;
  frequencyValue: number;
  frequencyUnit: PmFrequencyUnit;
  vendorId: string;
  startDate: string;
  status: PmProgramStatus;
  remarks?: string;
  equipmentScopeMode: PmEquipmentScopeMode;
  // Wajib diisi (end >= start) hanya kalau equipmentScopeMode === 'PER_PERIOD'.
  coverageStartYear?: number;
  coverageEndYear?: number;
  equipmentIds: string[];
  checklistItems: PmChecklistItemFormValue[];
}

export interface PmProgramCoverage {
  year: number;
  totalPool: number;
  completed: number;
  percentage: number;
}

export interface PmProgramQueryParams {
  page: number;
  limit: number;
  search?: string;
  status?: PmProgramStatus | '';
  vendorId?: string | '';
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

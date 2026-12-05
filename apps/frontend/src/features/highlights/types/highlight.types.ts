// Cermin dari HighlightItem di backend (HighlightsService) — gabungan 4 sumber
// (Corrective Maintenance, PM Period Execution, Work Order, entry Manual) yang ditandai
// highlight. MANUAL beda dari 3 lainnya: tidak ada halaman/modul asal (linkTo kosong),
// diedit lewat dialog inline di halaman ini sendiri (lihat ManualHighlightFormDialog).
export type HighlightType = 'CORRECTIVE_MAINTENANCE' | 'PM_EXECUTION' | 'WORK_ORDER' | 'MANUAL';

export interface HighlightItem {
  id: string;
  type: HighlightType;
  linkTo: string;
  title: string;
  date: string | null;
  status: string;
  equipmentTag: string | null;
  equipmentService: string | null;
}

// Status entry Highlight manual — persis ManualHighlightStatus di backend, reuse styling
// StatusBadge yang sama dengan MaintenanceStatus (OPEN/IN_PROGRESS/COMPLETED/CANCELLED).
export type ManualHighlightStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface ManualHighlight {
  id: string;
  title: string;
  description: string | null;
  date: string | null;
  status: ManualHighlightStatus;
  equipmentId: string | null;
  equipment: { id: string; tagNumber: string; service: string } | null;
  createdById: string;
  createdBy: { id: string; fullName: string };
  createdAt: string;
  updatedAt: string;
}

export interface ManualHighlightFormValues {
  title: string;
  description?: string;
  date?: string;
  equipmentId?: string;
  status?: ManualHighlightStatus;
}

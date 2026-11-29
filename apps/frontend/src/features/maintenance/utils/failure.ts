import type { FailureCategory, FailureMode } from '../types/maintenance.types';

// Satu sumber untuk label & teks bantuan Failure Category / Failure Mode — sebelumnya
// diduplikasi di form, halaman detail, dan 2 komponen dashboard.

export const FAILURE_CATEGORY_OPTIONS: { value: FailureCategory; label: string; hint: string }[] = [
  { value: 'INSTRUMENT', label: 'Instrument', hint: 'Perangkat ukur / final element itu sendiri rusak (sensor, transmitter, positioner, gauge).' },
  { value: 'ELECTRICAL', label: 'Electrical', hint: 'Catu daya, kabel, grounding, terminal, barrier/isolator, coil solenoid.' },
  { value: 'MECHANICAL', label: 'Mechanical', hint: 'Bagian mekanik: body/stem/seal valve, actuator, tubing/impulse line, mounting, kebocoran fisik.' },
  { value: 'COMMUNICATION', label: 'Communication', hint: 'Link komunikasi putus/error: HART, Fieldbus, Modbus, jaringan.' },
  { value: 'CONFIGURATION', label: 'Configuration', hint: 'Salah setting: parameter, range, scaling, tuning.' },
  { value: 'CALIBRATION', label: 'Calibration', hint: 'Geser / di luar toleransi dan butuh kalibrasi atau adjust (perangkat masih sehat).' },
  { value: 'PROCESS', label: 'Process', hint: 'Kondisi proses di luar normal yang memengaruhi pembacaan — bukan kerusakan perangkat.' },
  { value: 'CONTROL_SYSTEM', label: 'Control System (DCS/PLC/SIS)', hint: 'I/O card, controller, logic, atau software DCS/PLC/SIS.' },
  { value: 'UTILITY', label: 'Utility Supply', hint: 'Suplai pendukung: instrument air, power supply/UPS, hydraulic.' },
  { value: 'OTHER', label: 'Other / Unknown', hint: 'Di luar kategori lain, atau penyebabnya belum diketahui.' },
];

export const FAILURE_MODE_OPTIONS: { value: FailureMode; label: string }[] = [
  { value: 'NO_OUTPUT', label: 'No output / sinyal hilang' },
  { value: 'ERRATIC', label: 'Erratic / tidak stabil' },
  { value: 'DRIFT', label: 'Drift / di luar toleransi' },
  { value: 'STUCK', label: 'Stuck / tidak bergerak' },
  { value: 'LEAKAGE', label: 'Bocor' },
  { value: 'PLUGGED', label: 'Tersumbat' },
  { value: 'SPURIOUS', label: 'Alarm / trip palsu' },
  { value: 'COMMUNICATION_LOSS', label: 'Komunikasi putus' },
  // 8 mode berikut ditambah 30 Nov 2026 — sebelumnya daftar di atas cuma mencakup gejala
  // fisik instrumen lapangan, tidak ada yang representatif utk Electrical/Control System
  // (DCS/PLC/SIS). Lihat FAILURE_MODE_BY_CATEGORY di bawah untuk pemetaan per kategori.
  { value: 'POWER_SUPPLY_FAULT', label: 'Power supply / catu daya bermasalah' },
  { value: 'SHORT_OPEN_CIRCUIT', label: 'Hubung singkat / rangkaian putus' },
  { value: 'GROUNDING_FAULT', label: 'Grounding / isolasi bermasalah' },
  { value: 'OVERHEATING', label: 'Overheating / panas berlebih' },
  { value: 'EMI_INTERFERENCE', label: 'Gangguan elektromagnetik (EMI/RFI)' },
  { value: 'IO_CPU_FAULT', label: 'I/O card / CPU controller rusak' },
  { value: 'SOFTWARE_LOGIC_ERROR', label: 'Software / logic error' },
  { value: 'WEAR_CORROSION', label: 'Aus / korosi' },
  { value: 'OTHER', label: 'Lainnya' },
];

// Failure Mode mana yang relevan utk tiap Failure Category (Opsi B, 30 Nov 2026) — sesuai
// prinsip ISO 14224 bahwa failure mode itu equipment/disiplin-specific, bukan 1 daftar
// generik yang sama utk semua. OTHER (kategori) sengaja tidak dipetakan di sini — artinya
// tampilkan semua mode (lihat getFailureModeOptionsForCategory), karena kategorinya sendiri
// belum jelas/di luar kategori lain.
const FAILURE_MODE_BY_CATEGORY: Partial<Record<FailureCategory, FailureMode[]>> = {
  INSTRUMENT: ['NO_OUTPUT', 'ERRATIC', 'DRIFT', 'STUCK', 'LEAKAGE', 'PLUGGED', 'SPURIOUS', 'OTHER'],
  ELECTRICAL: ['POWER_SUPPLY_FAULT', 'SHORT_OPEN_CIRCUIT', 'GROUNDING_FAULT', 'OVERHEATING', 'EMI_INTERFERENCE', 'NO_OUTPUT', 'OTHER'],
  MECHANICAL: ['STUCK', 'LEAKAGE', 'PLUGGED', 'WEAR_CORROSION', 'OTHER'],
  COMMUNICATION: ['COMMUNICATION_LOSS', 'EMI_INTERFERENCE', 'SHORT_OPEN_CIRCUIT', 'OTHER'],
  CONFIGURATION: ['SOFTWARE_LOGIC_ERROR', 'OTHER'],
  CALIBRATION: ['DRIFT', 'OTHER'],
  PROCESS: ['ERRATIC', 'OTHER'],
  CONTROL_SYSTEM: ['IO_CPU_FAULT', 'POWER_SUPPLY_FAULT', 'SOFTWARE_LOGIC_ERROR', 'EMI_INTERFERENCE', 'COMMUNICATION_LOSS', 'SPURIOUS', 'OVERHEATING', 'OTHER'],
  UTILITY: ['POWER_SUPPLY_FAULT', 'LEAKAGE', 'PLUGGED', 'OTHER'],
};

// Dipakai form (bukan FAILURE_MODE_OPTIONS langsung) supaya pilihan Failure Mode menyempit
// sesuai Failure Category yang sedang dipilih. `currentValue` SELALU ikut ditampilkan
// walau di luar pemetaan kategori ini — penting utk data lama (sebelum 30 Nov 2026, saat
// mode masih 1 daftar datar) supaya tidak "hilang" diam-diam saat dibuka utk diedit.
export function getFailureModeOptionsForCategory(category: FailureCategory | '', currentValue?: FailureMode | '' | null) {
  const allowed = category ? FAILURE_MODE_BY_CATEGORY[category] : undefined;
  if (!allowed) return FAILURE_MODE_OPTIONS; // kategori kosong / OTHER / belum terpetakan -> semua mode
  const options = FAILURE_MODE_OPTIONS.filter((o) => allowed.includes(o.value));
  if (currentValue && !allowed.includes(currentValue as FailureMode)) {
    const current = FAILURE_MODE_OPTIONS.find((o) => o.value === currentValue);
    if (current) return [...options, current];
  }
  return options;
}

export const FAILURE_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  FAILURE_CATEGORY_OPTIONS.map((o) => [o.value, o.label]),
);

export const FAILURE_MODE_LABEL: Record<string, string> = Object.fromEntries(
  FAILURE_MODE_OPTIONS.map((o) => [o.value, o.label]),
);

export function failureCategoryLabel(value: string | null | undefined): string {
  return value ? (FAILURE_CATEGORY_LABEL[value] ?? value) : '—';
}

export function failureModeLabel(value: string | null | undefined): string {
  return value ? (FAILURE_MODE_LABEL[value] ?? value) : '—';
}

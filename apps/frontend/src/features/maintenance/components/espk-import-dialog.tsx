import { useRef, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, TriangleAlert, UploadCloud, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/axios';
import { useCommitEspkImport, useEspkImportRows, usePreviewEspkImport } from '../hooks/use-maintenance-import';
import { EspkImportRowEditor } from './espk-import-row-editor';
import type { EspkImportPreviewResult, ImportRowSeverity } from '../types/maintenance.types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Step = 'select' | 'preview' | 'done';

const ROWS_PER_PAGE = 20;

const SEVERITY_ICON: Record<ImportRowSeverity, React.ReactNode> = {
  OK: <CheckCircle2 className="h-3.5 w-3.5 text-success" />,
  WARNING: <TriangleAlert className="h-3.5 w-3.5 text-warning" />,
  ERROR: <XCircle className="h-3.5 w-3.5 text-danger" />,
};

// Import ESPK — bulk import dari export sistem e-SPK eksternal ("Draft SPK", 26 kolom, header
// baris dideteksi otomatis). Dua kelas baris tidak lengkap (keputusan 30 Nov 2026):
// - ERROR (maintenanceDate/problemDescription kosong): baris diblok total, tidak bisa commit
//   sampai dilengkapi lewat EspkImportRowEditor.
// - WARNING (equipmentId/technicianId/failureCategory kosong): baris TETAP bisa di-commit —
//   bisa dilengkapi sekarang (opsional, editor sama) ATAU dibiarkan, ditandai "Perlu Review"
//   di tabel Corrective Maintenance dan dilengkapi belakangan lewat edit biasa (pola yang sama
//   dengan Antrian Belum Terhubung di Work Order).
// Kunci dedup: nomor ESPK (Reg Number) — kalau sudah ada di sistem, baris otomatis dilewati
// saat commit (lihat skippedRows).
export function EspkImportDialog({ open, onOpenChange }: Props) {
  const [step, setStep] = useState<Step>('select');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<EspkImportPreviewResult | null>(null);
  const [severityFilter, setSeverityFilter] = useState<ImportRowSeverity | undefined>(undefined);
  const [rowsPage, setRowsPage] = useState(1);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewMutation = usePreviewEspkImport();
  const commitMutation = useCommitEspkImport();
  const rowsQuery = useEspkImportRows(preview?.batchId ?? null, {
    severity: severityFilter,
    page: rowsPage,
    limit: ROWS_PER_PAGE,
  });

  function reset() {
    setStep('select');
    setFile(null);
    setError(null);
    setPreview(null);
    setSeverityFilter(undefined);
    setRowsPage(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleClose(nextOpen: boolean) {
    if (!nextOpen) reset();
    onOpenChange(nextOpen);
  }

  async function handlePreview() {
    if (!file) {
      setError('Pilih file export sistem e-SPK (.xlsx) terlebih dahulu');
      return;
    }
    setError(null);
    try {
      const result = await previewMutation.mutateAsync(file);
      setPreview(result);
      setSeverityFilter(result.errorRows > 0 ? 'ERROR' : result.warningRows > 0 ? 'WARNING' : undefined);
      setRowsPage(1);
      setStep('preview');
    } catch (err: any) {
      setError(getErrorMessage(err, 'Gagal memproses file — pastikan file adalah export asli sistem e-SPK ("Draft SPK")'));
    }
  }

  async function handleCommit() {
    if (!preview) return;
    try {
      const result = await commitMutation.mutateAsync(preview.batchId);
      toast.success(
        `${result.insertedCount} data maintenance diimpor${result.skippedCount > 0 ? ` (${result.skippedCount} baris dilewati — nomor ESPK sudah ada)` : ''}`,
      );
      setStep('done');
    } catch (err: any) {
      toast.error(getErrorMessage(err, 'Gagal commit — coba upload & preview ulang'));
    }
  }

  function handleFilterChange(next: ImportRowSeverity | undefined) {
    setSeverityFilter(next);
    setRowsPage(1);
  }

  const rows = rowsQuery.data?.data ?? [];
  const rowsMeta = rowsQuery.data?.meta;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import ESPK (Corrective Maintenance)</DialogTitle>
        </DialogHeader>

        {step === 'select' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-dashed border-border bg-surface-2/60 p-4 text-sm text-text">
              Upload file export asli dari sistem e-SPK ("Draft SPK", maks 5MB) — struktur kolom tidak perlu diedit
              dulu. Baris dengan nomor ESPK yang sudah ada di sistem otomatis dilewati (tidak ditulis ulang). Baris
              baru yang Tag Number / Teknisi / Failure Category-nya belum cocok tetap bisa di-commit — bisa
              dilengkapi sekarang, atau dibiarkan dan ditandai "Perlu Review" untuk dilengkapi belakangan.
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setError(null);
              }}
              className="block w-full text-sm text-text-muted file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white hover:file:bg-primary/90"
            />
            {error && <p className="text-sm text-danger">{error}</p>}
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-6 gap-2 text-center text-sm">
              <div className="rounded-lg border border-border bg-surface-2/60 p-2">
                <div className="text-lg font-semibold text-text">{preview.totalRows}</div>
                <div className="text-xs text-text-muted">Total baris</div>
              </div>
              <button
                type="button"
                onClick={() => handleFilterChange(undefined)}
                className={`rounded-lg border p-2 transition-colors ${severityFilter === undefined ? 'border-primary bg-primary/10' : 'border-border bg-surface-2/60'}`}
              >
                <div className="text-lg font-semibold text-success">{preview.okRows}</div>
                <div className="text-xs text-text-muted">OK</div>
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange('WARNING')}
                className={`rounded-lg border p-2 transition-colors ${severityFilter === 'WARNING' ? 'border-primary bg-primary/10' : 'border-border bg-surface-2/60'}`}
              >
                <div className="text-lg font-semibold text-warning">{preview.warningRows}</div>
                <div className="text-xs text-text-muted">Perlu Review</div>
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange('ERROR')}
                className={`rounded-lg border p-2 transition-colors ${severityFilter === 'ERROR' ? 'border-primary bg-primary/10' : 'border-border bg-surface-2/60'}`}
              >
                <div className="text-lg font-semibold text-danger">{preview.errorRows}</div>
                <div className="text-xs text-text-muted">Error</div>
              </button>
              <div className="rounded-lg border border-border bg-surface-2/60 p-2">
                <div className="text-lg font-semibold text-text">{preview.skippedRows}</div>
                <div className="text-xs text-text-muted">Dilewati (sudah ada)</div>
              </div>
              <div className="rounded-lg border border-border bg-surface-2/60 p-2">
                <div className="text-lg font-semibold text-text">{preview.okRows + preview.warningRows - preview.skippedRows}</div>
                <div className="text-xs text-text-muted">Akan diimpor</div>
              </div>
            </div>

            {preview.errorRows > 0 && (
              <p className="text-sm text-danger">
                Masih ada {preview.errorRows} baris error — lengkapi dulu Issued Date/Malfunction Report-nya di file
                sumber. Commit tidak bisa dilakukan sampai semua error selesai.
              </p>
            )}
            {preview.errorRows === 0 && preview.warningRows > 0 && (
              <p className="text-sm text-warning">
                Ada {preview.warningRows} baris dengan equipment/teknisi/failure category belum lengkap — boleh
                dilengkapi sekarang di bawah, atau tetap di-commit dan ditandai "Perlu Review" untuk dilengkapi
                belakangan.
              </p>
            )}

            <div className="max-h-96 overflow-y-auto rounded-lg border border-border">
              {rowsQuery.isLoading ? (
                <p className="p-4 text-sm text-text-muted">Memuat baris...</p>
              ) : rows.length === 0 ? (
                <p className="p-4 text-sm text-text-muted">Tidak ada baris dengan filter ini.</p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {rows.map((row) => (
                    <li key={row.rowNumber} className="p-2">
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 shrink-0">{SEVERITY_ICON[row.severity]}</span>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-text">
                            {row.raw.spkNumber || `Baris ${row.rowNumber}`} — {row.raw.tagNumberRaw || '(tag kosong)'}
                            {row.raw.isDuplicate && (
                              <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-normal text-text-muted">
                                sudah ada, dilewati
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-text-muted">{row.raw.problemDescription || '—'}</p>
                          {row.messages.length > 0 && (
                            <ul
                              className={`mt-0.5 space-y-0.5 text-xs ${row.severity === 'WARNING' ? 'text-warning' : 'text-danger'}`}
                            >
                              {row.messages.map((m, idx) => (
                                <li key={idx}>{m}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                      {(row.severity === 'ERROR' || row.severity === 'WARNING') && !row.raw.isDuplicate && (
                        <EspkImportRowEditor batchId={preview.batchId} row={row} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {rowsMeta && rowsMeta.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 text-sm text-text-muted">
                <Button
                  type="button"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={rowsPage <= 1}
                  onClick={() => setRowsPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span>
                  Halaman {rowsMeta.page} / {rowsMeta.totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={rowsPage >= rowsMeta.totalPages}
                  onClick={() => setRowsPage((p) => p + 1)}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        )}

        {step === 'done' && preview && (
          <div className="space-y-2 rounded-lg border border-success/30 bg-success/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium text-text">
              <CheckCircle2 className="h-4 w-4 text-success" />
              Berhasil — {commitMutation.data?.insertedCount ?? 0} data Corrective Maintenance diimpor.
            </p>
            {(commitMutation.data?.skippedCount ?? 0) > 0 && (
              <p className="text-text-muted">
                {commitMutation.data?.skippedCount} baris dilewati karena nomor ESPK-nya sudah ada di sistem.
              </p>
            )}
            <p className="text-text-muted">File: {preview.filename}</p>
          </div>
        )}

        <DialogFooter>
          {step === 'select' && (
            <>
              <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                Tutup
              </Button>
              <Button type="button" onClick={handlePreview} disabled={!file || previewMutation.isPending}>
                <UploadCloud className="h-4 w-4" />
                {previewMutation.isPending ? 'Memvalidasi...' : 'Upload & Preview'}
              </Button>
            </>
          )}

          {step === 'preview' && (
            <>
              <Button type="button" variant="outline" onClick={reset}>
                Upload File Lain
              </Button>
              <Button type="button" onClick={handleCommit} disabled={!preview?.canCommit || commitMutation.isPending}>
                {commitMutation.isPending
                  ? 'Menyimpan...'
                  : `Commit ${preview ? preview.okRows + preview.warningRows - preview.skippedRows : 0} Baris Baru`}
              </Button>
            </>
          )}

          {step === 'done' && (
            <Button type="button" onClick={() => handleClose(false)}>
              Selesai
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

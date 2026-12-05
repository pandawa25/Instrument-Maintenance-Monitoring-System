import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { useCrudForm } from '@/lib/use-crud-form';
import { useEquipmentLookup } from '@/features/maintenance/hooks/use-maintenance-lookups';
import { useCreateManualHighlight, useManualHighlight, useUpdateManualHighlight } from '../hooks/use-highlights';
import type { ManualHighlight, ManualHighlightFormValues } from '../types/highlight.types';

const EMPTY_FORM: ManualHighlightFormValues = { title: '', description: '', date: '', equipmentId: '' };

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // id entry yang diedit — null/undefined = mode tambah baru.
  editingId?: string | null;
}

// Dialog tambah/edit entry Highlight manual — mengakomodasi pekerjaan highlight yang BUKAN
// berasal dari Corrective Maintenance/PM Execution/Work Order (toggle bintang otomatis di
// modul masing-masing). Status diubah jadi Selesai/Batal di sini langsung menghilangkan entry
// dari daftar Highlight aktif (lihat backend HighlightsRepository.findHighlightedManual()),
// record TIDAK dihapus (hanya DELETE eksplisit lewat tombol Hapus yang menghapusnya).
export function ManualHighlightFormDialog({ open, onOpenChange, editingId }: Props) {
  const { data: equipmentOptions } = useEquipmentLookup();
  const { data: editingEntity } = useManualHighlight(open ? (editingId ?? undefined) : undefined);

  const { form, setForm, isEdit, isSaving, handleSubmit } = useCrudForm<ManualHighlight, ManualHighlightFormValues>({
    open,
    entity: editingEntity,
    emptyForm: EMPTY_FORM,
    mapToForm: (m) => ({
      title: m.title,
      description: m.description ?? '',
      date: m.date ?? '',
      equipmentId: m.equipmentId ?? '',
      status: m.status,
    }),
    createMutation: useCreateManualHighlight(),
    updateMutation: useUpdateManualHighlight(),
    getId: (m) => m.id,
    onSuccess: () => onOpenChange(false),
    successMessage: { create: 'Highlight manual berhasil ditambahkan', update: 'Highlight manual berhasil diperbarui' },
    errorMessage: 'Gagal menyimpan highlight manual',
    mapToPayload: (f) => ({
      ...f,
      description: f.description || undefined,
      date: f.date || undefined,
      equipmentId: f.equipmentId || undefined,
    }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Highlight Manual' : 'Tambah Highlight Manual'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="title">Judul Pekerjaan</Label>
            <Input
              id="title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="mis. Perbaikan panel listrik gudang spare part"
              maxLength={255}
              required
            />
          </div>

          <div>
            <Label htmlFor="description">Deskripsi</Label>
            <Textarea
              id="description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              maxLength={1000}
              rows={3}
            />
          </div>

          <div>
            <Label htmlFor="equipmentId">Equipment (opsional)</Label>
            <SearchableSelect
              id="equipmentId"
              value={form.equipmentId ?? ''}
              onChange={(equipmentId) => setForm({ ...form, equipmentId })}
              options={(equipmentOptions ?? []).map((item) => ({
                value: item.id,
                label: item.tagNumber,
                sublabel: item.service,
              }))}
              placeholder="Pilih equipment (opsional)..."
              searchPlaceholder="Cari tag number / service..."
              emptyText="Tidak ada equipment yang cocok."
            />
          </div>

          <div>
            <Label htmlFor="date">Tanggal (opsional)</Label>
            <Input
              id="date"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </div>

          {isEdit && (
            <div>
              <Label htmlFor="status">Status</Label>
              <Select
                id="status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ManualHighlightFormValues['status'] })}
              >
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
              <p className="mt-1 text-xs text-text-muted">
                Status Completed/Cancelled akan menghilangkan entry ini dari daftar Highlight aktif.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Validasi `sortBy` dari query param terhadap whitelist kolom yang memang
 * dimaksudkan untuk bisa di-sort di endpoint tsb, sebelum dipakai sebagai
 * Prisma `orderBy` key.
 *
 * Tanpa ini, `sortBy` (cuma di-validasi `@IsString()` di PaginationQueryDto)
 * bisa diisi client dengan nama kolom APAPUN — termasuk kolom yang tidak ada
 * di model, yang menyebabkan Prisma melempar `PrismaClientValidationError`.
 * Error itu bukan `PrismaClientKnownRequestError`, jadi sebelum perbaikan ini
 * GlobalExceptionFilter mengembalikan `exception.message` mentah (berisi
 * nama tabel/kolom/detail skema) langsung ke response API.
 *
 * Fallback DIAM-DIAM ke kolom default kalau sortBy tidak dikenal — bukan
 * throw error — supaya tidak ada perubahan perilaku untuk request lama yang
 * kebetulan salah ketik, cuma menutup celah untuk input yang disengaja.
 */
export function buildSafeOrderBy<T extends string>(
  sortBy: string | undefined,
  sortOrder: 'asc' | 'desc',
  allowedFields: readonly T[],
  fallbackField: T,
  // Kolom nullable yang NULL-nya harus selalu di akhir, apa pun arah sort-nya — defaultnya
  // Postgres untuk ORDER BY x DESC adalah NULLS FIRST, yang bikin baris "stub" (field belum
  // diisi, mis. Notification yang baru dikenal dari referensi Work Order tapi belum pernah
  // di-import dari file Notification sendiri — lihat NotificationsRepository) numpuk di
  // halaman pertama dan terlihat seperti "data kosong semua". Tanpa daftar ini, perilaku
  // sort kolom lain TIDAK berubah (backward compatible, default array kosong).
  nullsLastFields: readonly T[] = [],
): Record<string, 'asc' | 'desc' | { sort: 'asc' | 'desc'; nulls: 'last' }> {
  const field = sortBy && (allowedFields as readonly string[]).includes(sortBy) ? sortBy : fallbackField;
  if ((nullsLastFields as readonly string[]).includes(field)) {
    return { [field]: { sort: sortOrder, nulls: 'last' } };
  }
  return { [field]: sortOrder };
}

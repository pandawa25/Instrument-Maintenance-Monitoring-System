import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationsRepository } from './notifications.repository';
import { QueryNotificationDto } from './dto/query-notification.dto';
import { buildPaginationMeta, PaginatedResult } from '../../common/dto/pagination-query.dto';

// description & userStatus SELALU terisi dari file Notification ERP asli (kolom wajib —
// lihat NotificationImportService.parseWorkbook/validateRow). Kalau keduanya null, baris ini
// cuma "stub" yang dikenal lewat referensi notification_no di file Work Order — belum pernah
// di-import dari file Notification-nya sendiri. Ditandai di sini (bukan di FE) supaya logic
// bisnisnya satu tempat.
function withIncompleteFlag<T extends { description: string | null; userStatus: string | null }>(row: T) {
  return { ...row, isIncomplete: row.description === null && row.userStatus === null };
}

@Injectable()
export class NotificationsService {
  constructor(private readonly repository: NotificationsRepository) {}

  async findAll(query: QueryNotificationDto): Promise<PaginatedResult<unknown>> {
    const { rows, total } = await this.repository.findMany(query);
    return { data: rows.map(withIncompleteFlag), meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async findOne(id: string) {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new NotFoundException('Data Notification tidak ditemukan');
    }
    return withIncompleteFlag(row);
  }

  /** Ringkasan jumlah per tahap siklus (Dalam Proses/Selesai) — dipakai stepper di atas list. */
  getStageCounts(query: QueryNotificationDto) {
    return this.repository.getStageCounts(query);
  }

  /** Daftar distinct Notifictn type (non-null) dari data yang sudah ter-import, utk dropdown filter. */
  getNotifTypes() {
    return this.repository.getDistinctNotifTypes();
  }
}

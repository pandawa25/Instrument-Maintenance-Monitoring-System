import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationsRepository } from './notifications.repository';
import { QueryNotificationDto } from './dto/query-notification.dto';
import { buildPaginationMeta, PaginatedResult } from '../../common/dto/pagination-query.dto';

@Injectable()
export class NotificationsService {
  constructor(private readonly repository: NotificationsRepository) {}

  async findAll(query: QueryNotificationDto): Promise<PaginatedResult<unknown>> {
    const { rows, total } = await this.repository.findMany(query);
    return { data: rows, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async findOne(id: string) {
    const row = await this.repository.findById(id);
    if (!row) {
      throw new NotFoundException('Data Notification tidak ditemukan');
    }
    return row;
  }

  /** Ringkasan jumlah per tahap siklus (Dalam Proses/Selesai) — dipakai stepper di atas list. */
  getStageCounts(query: QueryNotificationDto) {
    return this.repository.getStageCounts(query);
  }
}

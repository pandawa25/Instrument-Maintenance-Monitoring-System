import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationsRepository } from './notifications.repository';
import { NotificationImportService } from './notification-import.service';
import { ImportBatchRepository } from '../equipment/import-batch.repository';
import { EquipmentModule } from '../equipment/equipment.module';

@Module({
  // EquipmentModule: dipakai untuk matching tag saat import (findAllActiveEquipmentByTagUpper)
  // — pola sama persis WorkOrdersModule.
  imports: [EquipmentModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsRepository, NotificationImportService, ImportBatchRepository],
})
export class NotificationsModule {}

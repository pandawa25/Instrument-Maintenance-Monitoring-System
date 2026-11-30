import { Module } from '@nestjs/common';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceService } from './maintenance.service';
import { MaintenanceImportService } from './maintenance-import.service';
import { MaintenanceRepository } from './maintenance.repository';
// ImportBatchRepository tidak di-export dari EquipmentModule — mengikuti pola yang sama dengan
// WorkOrdersModule: diimpor langsung dari file-nya dan di-provide ulang sebagai provider baru
// di sini (fresh instance per module, bukan singleton shared — konsisten dgn provider Nest lain).
import { ImportBatchRepository } from '../equipment/import-batch.repository';
import { EquipmentModule } from '../equipment/equipment.module';
import { UsersModule } from '../users/users.module';
import { SparePartsModule } from '../spare-parts/spare-parts.module';
import { WorkOrdersModule } from '../work-orders/work-orders.module';

@Module({
  // WorkOrdersModule: dipakai untuk validasi workOrderId opsional yang dikirim dari form CM
  // (lihat MaintenanceService.validateWorkOrder) — link ke modul Notification & Work Order.
  imports: [EquipmentModule, UsersModule, SparePartsModule, WorkOrdersModule], // dipakai untuk validasi equipmentId, technicianId & sparePartId + sinkronisasi areaId
  controllers: [MaintenanceController],
  providers: [MaintenanceService, MaintenanceRepository, MaintenanceImportService, ImportBatchRepository],
  exports: [MaintenanceService], // dipakai AttachmentsModule untuk validasi entityId
})
export class MaintenanceModule {}

import { Module } from '@nestjs/common';
import { ManualHighlightsController } from './manual-highlights.controller';
import { ManualHighlightsService } from './manual-highlights.service';
import { ManualHighlightsRepository } from './manual-highlights.repository';
import { EquipmentModule } from '../equipment/equipment.module';

@Module({
  imports: [EquipmentModule], // dipakai untuk validasi equipmentId opsional
  controllers: [ManualHighlightsController],
  providers: [ManualHighlightsService, ManualHighlightsRepository],
})
export class ManualHighlightsModule {}

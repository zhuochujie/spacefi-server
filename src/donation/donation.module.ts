import { Module } from '@nestjs/common';
import { DonationController } from './donation.controller';
import { DonationCoreModule } from './donation-core.module';
import { MaintenanceModule } from 'src/maintenance/maintenance.module';

@Module({
  imports: [DonationCoreModule, MaintenanceModule],
  controllers: [DonationController],
  exports: [DonationCoreModule],
})
export class DonationModule {}

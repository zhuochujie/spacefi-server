import { Module } from '@nestjs/common';
import { DonationController } from './donation.controller';
import { DonationCoreModule } from './donation-core.module';

@Module({
  imports: [DonationCoreModule],
  controllers: [DonationController],
  exports: [DonationCoreModule],
})
export class DonationModule {}

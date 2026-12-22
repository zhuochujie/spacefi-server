import { Module } from '@nestjs/common';
import { ConfigModule } from 'src/config/config.module';
import { DonationService } from './donation.service';
import { EcosystemCoreModule } from 'src/ecosystem/ecosystem-core.module';

@Module({
  imports: [ConfigModule, EcosystemCoreModule],
  providers: [DonationService],
  exports: [DonationService],
})
export class DonationCoreModule {}

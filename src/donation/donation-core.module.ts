import { Module } from '@nestjs/common';
import { ConfigModule } from 'src/config/config.module';
import { DonationService } from './donation.service';

@Module({
  imports: [ConfigModule],
  providers: [DonationService],
  exports: [DonationService],
})
export class DonationCoreModule {}

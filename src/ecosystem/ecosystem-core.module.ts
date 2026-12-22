import { Module } from '@nestjs/common';
import { ConfigModule } from 'src/config/config.module';
import { ContributionService } from './contribution.service';
import { EcosystemService } from './ecosystem.service';

@Module({
  imports: [ConfigModule],
  providers: [ContributionService, EcosystemService],
  exports: [ContributionService, EcosystemService],
})
export class EcosystemCoreModule {}

import { Module } from '@nestjs/common';
import { ConfigModule } from 'src/config/config.module';
import { MinerRewardDistributionService } from './miner-reward-distribution.service';

@Module({
  imports: [ConfigModule],
  providers: [MinerRewardDistributionService],
  exports: [MinerRewardDistributionService],
})
export class MinerRewardDistributionModule {}

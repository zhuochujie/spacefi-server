import { Module } from '@nestjs/common';
import { MaintenanceModule } from 'src/maintenance/maintenance.module';
import { MarketCoreModule } from 'src/market/market-core.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { BuybackCoreModule } from 'src/buyback/buyback-core.module';
import { MinerRewardDistributionModule } from 'src/miner/miner-reward-distribution.module';

@Module({
  imports: [
    MaintenanceModule,
    MarketCoreModule,
    BuybackCoreModule,
    MinerRewardDistributionModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}

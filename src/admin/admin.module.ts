import { Module } from '@nestjs/common';
import { MaintenanceModule } from 'src/maintenance/maintenance.module';
import { MarketCoreModule } from 'src/market/market-core.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { BuybackCoreModule } from 'src/buyback/buyback-core.module';
import { MinerRewardDistributionModule } from 'src/miner/miner-reward-distribution.module';
import { DonationCoreModule } from 'src/donation/donation-core.module';

@Module({
  imports: [
    MaintenanceModule,
    MarketCoreModule,
    BuybackCoreModule,
    MinerRewardDistributionModule,
    DonationCoreModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}

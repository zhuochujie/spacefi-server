import { Module } from '@nestjs/common';
import { MaintenanceModule } from 'src/maintenance/maintenance.module';
import { MarketCoreModule } from 'src/market/market-core.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { BuybackCoreModule } from 'src/buyback/buyback-core.module';
import { MinerRewardDistributionModule } from 'src/miner/miner-reward-distribution.module';
import { DonationCoreModule } from 'src/donation/donation-core.module';
import { EcosystemCoreModule } from 'src/ecosystem/ecosystem-core.module';
import { ConfigModule } from 'src/config/config.module';

@Module({
  imports: [
    MaintenanceModule,
    MarketCoreModule,
    BuybackCoreModule,
    MinerRewardDistributionModule,
    DonationCoreModule,
    EcosystemCoreModule,
    ConfigModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}

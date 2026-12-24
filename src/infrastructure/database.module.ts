import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { AccountBalanceLog } from 'src/account/entities/account-balance-log.entity';
import { AccountRelation } from 'src/account/entities/account-relation.entity';
import { AccountWithdrawSignature } from 'src/account/entities/account-withdraw-signature.entity';
import { Account } from 'src/account/entities/account.entity';
import { MarketMakerWhitelist } from 'src/account/entities/market-maker-whitelist.entity';
import { DividendLevelStat } from 'src/account/entities/dividend-level-stat.entity';
import { AdminUser } from 'src/admin-auth/entities/admin-user.entity';
import {
  optionalBoolEnv,
  requiredEnv,
  requiredIntEnv,
} from 'src/common/env.util';
import { Config } from 'src/config/entities/config.entity';
import { DividendRule } from 'src/config/entities/dividend-rule.entity';
import { AccountMiner } from 'src/miner/entities/account-miner.entity';
import { FreeMiner } from 'src/miner/entities/free-miner.entity';
import { MinerPurchaseSignature } from 'src/miner/entities/miner-purchase-signature.entity';
import { Miner } from 'src/miner/entities/miner.entity';
import { Notice } from 'src/notice/entities/Notice.entity';
import { BuybackPoolState } from 'src/buyback/entities/buyback-pool-state.entity';
import { BuybackSignature } from 'src/buyback/entities/buyback-signature.entity';
import { BuybackTrade } from 'src/buyback/entities/buyback-trade.entity';
import { BuybackBalanceLog } from 'src/buyback/entities/buyback-balance-log.entity';
import { BuybackPoolBalanceLog } from 'src/buyback/entities/buyback-pool-balance-log.entity';
import { DonationRound } from 'src/donation/entities/donation-round.entity';
import { DonationTicket } from 'src/donation/entities/donation-ticket.entity';
import { DonationState } from 'src/donation/entities/donation-state.entity';
import { DonationBurnLog } from 'src/donation/entities/donation-burn-log.entity';
import { ContributionLog } from 'src/ecosystem/entities/contribution-log.entity';
import { ContributionBurnLog } from 'src/ecosystem/entities/contribution-burn-log.entity';
import { ContributionBurnState } from 'src/ecosystem/entities/contribution-burn-state.entity';
import { MarketMakerContributionQualification } from 'src/ecosystem/entities/market-maker-contribution-qualification.entity';

const entities = [
  Account,
  MarketMakerWhitelist,
  AccountRelation,
  AccountBalanceLog,
  AccountWithdrawSignature,
  DividendLevelStat,
  AdminUser,
  Config,
  DividendRule,
  Miner,
  AccountMiner,
  MinerPurchaseSignature,
  FreeMiner,
  Notice,
  BuybackPoolState,
  BuybackSignature,
  BuybackTrade,
  BuybackBalanceLog,
  BuybackPoolBalanceLog,
  DonationRound,
  DonationTicket,
  DonationState,
  DonationBurnLog,
  ContributionLog,
  ContributionBurnLog,
  ContributionBurnState,
  MarketMakerContributionQualification,
];

@Global()
@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: requiredEnv('DB_HOST'),
      port: requiredIntEnv('DB_PORT'),
      username: requiredEnv('DB_USERNAME'),
      password: requiredEnv('DB_PASSWORD'),
      database: requiredEnv('DB_DATABASE'),
      synchronize: optionalBoolEnv('TYPEORM_SYNCHRONIZE', false),
      entities,
      namingStrategy: new SnakeNamingStrategy(),
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Account } from 'src/account/entities/account.entity';
import { MarketMakerWhitelist } from 'src/account/entities/market-maker-whitelist.entity';
import { ConfigService } from 'src/config/config.service';
import { ContributionService } from './contribution.service';
import { ContributionLogType } from './contribution.enums';
import { MarketMakerContributionQualification } from './entities/market-maker-contribution-qualification.entity';

@Injectable()
export class EcosystemService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly contributionService: ContributionService,
  ) {}

  async getMarketMakerEligibility(
    account: Account,
    manager = this.dataSource.manager,
  ) {
    const [qualification, eligibility, whitelisted] = await Promise.all([
      manager
        .getRepository(MarketMakerContributionQualification)
        .exists({ where: { accountId: account.id } }),
      this.configService.getMarketMakerEligibilityConfig(),
      manager
        .getRepository(MarketMakerWhitelist)
        .exists({ where: { accountId: account.id } }),
    ]);
    return {
      hasMarketMakerQualification: qualification,
      canApplyMarketMaker:
        qualification ||
        whitelisted ||
        account.nodeLevel === eligibility.nodeLevel ||
        Math.max(account.vipLevel, account.manualVipLevel) >=
          eligibility.vipLevel,
    };
  }

  async getAccountOverview(
    account: Account,
    manager = this.dataSource.manager,
  ) {
    const [config, eligibility] = await Promise.all([
      this.configService.getEcosystemQualificationConfig(),
      this.getMarketMakerEligibility(account, manager),
    ]);
    return {
      contributionBalance: account.contributionBalance,
      marketMakerContributionPrice:
        config.marketMakerContributionPrice.toString(),
      qualificationEnabled: config.enabled,
      isMarketMaker: account.isMarketMaker,
      ...eligibility,
    };
  }

  async getOverview(accountId: number) {
    const account = await this.dataSource
      .getRepository(Account)
      .findOneBy({ id: accountId });
    if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
    return this.getAccountOverview(account);
  }

  async getBurnPool(accountId: number) {
    const [account, ratio] = await Promise.all([
      this.dataSource.getRepository(Account).findOne({
        where: { id: accountId },
        select: {
          id: true,
          contributionBalance: true,
          contributionBurnBalance: true,
        },
      }),
      this.configService.getContributionAccelerationRatio(),
    ]);
    if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
    return {
      contributionBalance: account.contributionBalance,
      contributionBurnBalance: account.contributionBurnBalance,
      accelerationRatio: ratio.toString(),
    };
  }

  async purchaseMarketMakerQualification(accountId: number) {
    const config = await this.configService.getEcosystemQualificationConfig();
    // Preserve the existing redemption policy while moving ownership of it
    // to the ecosystem layer. No game round is needed for redemption.
    if (!config.enabled) throw new ForbiddenException('DONATION_DISABLED');
    return this.dataSource.transaction(async (manager) => {
      const account = await manager.getRepository(Account).findOne({
        where: { id: accountId },
        select: {
          id: true,
          isFrozen: true,
          isMarketMaker: true,
          nodeLevel: true,
          vipLevel: true,
          manualVipLevel: true,
          contributionBalance: true,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      if (account.isFrozen) throw new ForbiddenException('ACCOUNT_FROZEN');
      const eligibility = await this.getMarketMakerEligibility(
        account,
        manager,
      );
      if (account.isMarketMaker || eligibility.canApplyMarketMaker)
        throw new ConflictException('MARKET_MAKER_ALREADY_QUALIFIED');
      const price = config.marketMakerContributionPrice;
      if (BigInt(account.contributionBalance) < price)
        throw new ConflictException('INSUFFICIENT_CONTRIBUTION');
      const qualification = await manager
        .getRepository(MarketMakerContributionQualification)
        .save({
          accountId,
          contributionPrice: price.toString(),
          createdAt: Math.floor(Date.now() / 1000),
        });
      const contributionBalance = await this.contributionService.adjustBalance(
        manager,
        accountId,
        -price,
        {
          type: ContributionLogType.MarketMakerQualificationPurchase,
          referenceType: 'market_maker_qualification',
          referenceId: qualification.id,
          createdAt: qualification.createdAt,
        },
      );
      return { qualification, contributionBalance };
    });
  }
}

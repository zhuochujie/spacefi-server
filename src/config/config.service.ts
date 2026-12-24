import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { CustomException } from 'src/common/custom.exception';
import { Config } from './entities/config.entity';
import {
  DividendRule,
  DividendRuleCategory,
} from './entities/dividend-rule.entity';
import { AccountBalanceLogToken } from 'src/account/entities/account-balance-log.entity';
import { isAddress } from 'viem';

@Injectable()
export class ConfigService {
  static readonly VIP_FEE_BP_KEY = 'VIP_FEE_BP';
  static readonly NODE_FEE_BP_KEY = 'NODE_FEE_BP';
  static readonly INIT_CYCLE_SECONDS_KEY = 'INIT_CYCLE_SECONDS';
  static readonly MINER_REWARD_START_AT_KEY = 'MINER_REWARD_START_AT';
  static readonly MAX_CYCLE_SECONDS_KEY = 'MAX_CYCLE_SECONDS';
  static readonly MINER_EXTENDED_PER_CYCLE_SECONDS_KEY =
    'MINER_EXTENDED_PER_CYCLE_SECONDS';
  static readonly CYCLE_REWARD_BP_KEY = 'CYCLE_REWARD_BP';
  static readonly FEE_EXEMPT_MIN_NODE_LEVEL_KEY = 'FEE_EXEMPT_MIN_NODE_LEVEL';
  static readonly FEE_EXEMPT_MIN_VIP_LEVEL_KEY = 'FEE_EXEMPT_MIN_VIP_LEVEL';
  static readonly USDT_DIVIDEND_FEE_BP_KEY = 'USDT_DIVIDEND_FEE_BP';
  static readonly COMMISSION_MID_MINER_PRICE_WEI_KEY =
    'COMMISSION_MID_MINER_PRICE_WEI';
  static readonly COMMISSION_HIGH_MINER_PRICE_WEI_KEY =
    'COMMISSION_HIGH_MINER_PRICE_WEI';
  static readonly TEAM_REWARD_BP_KEY = 'TEAM_REWARD_BP';
  static readonly CONTRIBUTION_ACCELERATION_RATIO_KEY = 'CONTRIBUTION_ACCELERATION_RATIO';
  static readonly VIP_V1_MARKET_THRESHOLD_WEI_KEY =
    'VIP_V1_MARKET_THRESHOLD_WEI';
  static readonly SPACE_USDT_PRICE_WEI_KEY = 'SPACE_USDT_PRICE_WEI';
  static readonly FREE_MINER_PRICE_WEI_KEY = 'FREE_MINER_PRICE_WEI';
  static readonly FREE_MINER_CYCLE_REWARD_BP_KEY = 'FREE_MINER_CYCLE_REWARD_BP';
  static readonly FREE_MINER_CAN_INVITE_KEY = 'FREE_MINER_CAN_INVITE';
  static readonly BUYBACK_ENABLED_KEY = 'BUYBACK_ENABLED';
  static readonly BUYBACK_SELL_DEFAULT_PRICE_KEY =
    'BUYBACK_SELL_DEFAULT_PRICE_WEI';
  static readonly BUYBACK_SELL_TIER1_STEP_AMOUNT_KEY =
    'BUYBACK_SELL_TIER1_STEP_AMOUNT_WEI';
  static readonly BUYBACK_SELL_TIER1_STEP_DECREASE_KEY =
    'BUYBACK_SELL_TIER1_STEP_DECREASE_WEI';
  static readonly BUYBACK_SELL_TIER1_END_AMOUNT_KEY =
    'BUYBACK_SELL_TIER1_END_AMOUNT_WEI';
  static readonly BUYBACK_SELL_TIER2_END_AMOUNT_KEY =
    'BUYBACK_SELL_TIER2_END_AMOUNT_WEI';
  static readonly BUYBACK_SELL_TIER2_STEP_AMOUNT_KEY =
    'BUYBACK_SELL_TIER2_STEP_AMOUNT_WEI';
  static readonly BUYBACK_SELL_TIER2_STEP_DECREASE_KEY =
    'BUYBACK_SELL_TIER2_STEP_DECREASE_WEI';
  static readonly BUYBACK_SELL_DAILY_MAX_AMOUNT_KEY =
    'BUYBACK_SELL_DAILY_MAX_AMOUNT_WEI';
  static readonly BUYBACK_SELL_PRICE_RESET_DAYS_KEY =
    'BUYBACK_SELL_PRICE_RESET_DAYS';
  static readonly BUYBACK_SELL_TIER1_BURN_BP_KEY = 'BUYBACK_SELL_TIER1_BURN_BP';
  static readonly BUYBACK_SELL_TIER2_BURN_BP_KEY = 'BUYBACK_SELL_TIER2_BURN_BP';
  static readonly BUYBACK_SELL_TIER3_BURN_BP_KEY = 'BUYBACK_SELL_TIER3_BURN_BP';
  static readonly BUYBACK_SELL_FIXED_PRICE_KEY = 'BUYBACK_SELL_FIXED_PRICE_WEI';
  static readonly BUYBACK_SELL_FEE_BP_KEY = 'BUYBACK_SELL_FEE_BP';
  static readonly BUYBACK_MAKER_DEFAULT_PRICE_KEY =
    'BUYBACK_MAKER_DEFAULT_PRICE_WEI';
  static readonly BUYBACK_MAKER_FIRST_STEP_AMOUNT_KEY =
    'BUYBACK_MAKER_FIRST_STEP_AMOUNT_WEI';
  static readonly BUYBACK_MAKER_STEP_AMOUNT_KEY =
    'BUYBACK_MAKER_STEP_AMOUNT_WEI';
  static readonly BUYBACK_MAKER_STEP_INCREASE_KEY =
    'BUYBACK_MAKER_STEP_INCREASE_WEI';
  static readonly BUYBACK_MAKER_FIRST_STEP_INCREASE_KEY =
    'BUYBACK_MAKER_FIRST_STEP_INCREASE_WEI';
  static readonly BUYBACK_MAKER_FEE_SUBSIDY_ENABLED_KEY =
    'BUYBACK_MAKER_FEE_SUBSIDY_ENABLED';
  static readonly BUYBACK_MAKER_FEE_SUBSIDY_BP_KEY =
    'BUYBACK_MAKER_FEE_SUBSIDY_BP';
  static readonly BUYBACK_PUBLIC_MAKER_TRADES_START_AT_KEY =
    'BUYBACK_PUBLIC_MAKER_TRADES_START_AT';
  static readonly DONATION_ENABLED_KEY = 'DONATION_ENABLED';
  static readonly DONATION_TICKET_PRICE_KEY = 'DONATION_TICKET_PRICE_WEI';
  static readonly DONATION_MIN_TICKET_COUNT_KEY = 'DONATION_MIN_TICKET_COUNT';
  static readonly DONATION_MIN_PARTICIPANT_COUNT_KEY =
    'DONATION_MIN_PARTICIPANT_COUNT';
  static readonly DONATION_INTERVAL_SECONDS_KEY = 'DONATION_INTERVAL_SECONDS';
  static readonly DONATION_REWARD_BP_KEY = 'DONATION_REWARD_BP';
  static readonly DONATION_CONTRIBUTION_PER_SPACE_KEY =
    'DONATION_CONTRIBUTION_PER_SPACE_WEI';
  static readonly DONATION_MARKET_MAKER_PRICE_KEY =
    'DONATION_MARKET_MAKER_CONTRIBUTION_PRICE_WEI';

  constructor(
    @InjectRepository(Config)
    private readonly configRepository: Repository<Config>,
    @InjectRepository(DividendRule)
    private readonly dividendRuleRepository: Repository<DividendRule>,
  ) {}

  async initializeDefaults() {
    const configs = this.getDefaultConfigs();
    await this.configRepository.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        'initialize_default_configs',
      ]);

      const configRepository = manager.getRepository(Config);
      const existingConfigs = await configRepository.find({
        where: { key: In(configs.map((config) => config.key)) },
        select: {
          key: true,
        },
      });
      const existingConfigKeys = new Set(
        existingConfigs.map((config) => config.key),
      );
      const missingConfigs = configs.filter(
        (config) => !existingConfigKeys.has(config.key),
      );

      if (missingConfigs.length > 0) {
        await configRepository.insert(missingConfigs);
      }

      await this.initDividendRules(manager);
    });
  }

  async getWithdrawFeeBps() {
    const configs = await this.configRepository.find({
      where: {
        key: In([ConfigService.VIP_FEE_BP_KEY, ConfigService.NODE_FEE_BP_KEY]),
      },
    });
    const configMap = new Map(
      configs.map((config) => [config.key, config.value]),
    );
    const vipFeeBp = this.parseBp(
      ConfigService.VIP_FEE_BP_KEY,
      configMap.get(ConfigService.VIP_FEE_BP_KEY),
    );
    const nodeFeeBp = this.parseBp(
      ConfigService.NODE_FEE_BP_KEY,
      configMap.get(ConfigService.NODE_FEE_BP_KEY),
    );

    if (vipFeeBp + nodeFeeBp > 10000n) {
      throw new CustomException('INVALID_WITHDRAW_FEE_CONFIG', 500);
    }

    return {
      vipFeeBp,
      nodeFeeBp,
    };
  }

  async getContributionAccelerationRatio() {
    const key = ConfigService.CONTRIBUTION_ACCELERATION_RATIO_KEY;
    const values = await this.getConfigMap([key]);
    const ratio = this.parsePositiveBigInt(key, values.get(key));
    if (ratio >= 10n ** 28n) throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    return ratio;
  }

  async getMinerCycleConfig() {
    const configMap = await this.getConfigMap([
      ConfigService.INIT_CYCLE_SECONDS_KEY,
      ConfigService.MINER_REWARD_START_AT_KEY,
      ConfigService.MAX_CYCLE_SECONDS_KEY,
      ConfigService.MINER_EXTENDED_PER_CYCLE_SECONDS_KEY,
      ConfigService.CYCLE_REWARD_BP_KEY,
    ]);

    return {
      initCycle: this.parsePositiveInteger(
        ConfigService.INIT_CYCLE_SECONDS_KEY,
        configMap.get(ConfigService.INIT_CYCLE_SECONDS_KEY),
      ),
      rewardStartAt: this.parseNonNegativeInteger(
        ConfigService.MINER_REWARD_START_AT_KEY,
        configMap.get(ConfigService.MINER_REWARD_START_AT_KEY),
      ),
      maxCycle: this.parsePositiveInteger(
        ConfigService.MAX_CYCLE_SECONDS_KEY,
        configMap.get(ConfigService.MAX_CYCLE_SECONDS_KEY),
      ),
      minerExtendedPerCycle: this.parsePositiveInteger(
        ConfigService.MINER_EXTENDED_PER_CYCLE_SECONDS_KEY,
        configMap.get(ConfigService.MINER_EXTENDED_PER_CYCLE_SECONDS_KEY),
      ),
      cycleRewardBp: this.parseBp(
        ConfigService.CYCLE_REWARD_BP_KEY,
        configMap.get(ConfigService.CYCLE_REWARD_BP_KEY),
      ),
    };
  }

  async getMarketMakerEligibilityConfig() {
    const configMap = await this.getConfigMap([
      ConfigService.FEE_EXEMPT_MIN_NODE_LEVEL_KEY,
      ConfigService.FEE_EXEMPT_MIN_VIP_LEVEL_KEY,
    ]);

    return {
      nodeLevel: this.parsePositiveInteger(
        ConfigService.FEE_EXEMPT_MIN_NODE_LEVEL_KEY,
        configMap.get(ConfigService.FEE_EXEMPT_MIN_NODE_LEVEL_KEY),
      ),
      vipLevel: this.parsePositiveInteger(
        ConfigService.FEE_EXEMPT_MIN_VIP_LEVEL_KEY,
        configMap.get(ConfigService.FEE_EXEMPT_MIN_VIP_LEVEL_KEY),
      ),
    };
  }

  async getUsdtDividendFeeBp() {
    const config = await this.configRepository.findOne({
      where: { key: ConfigService.USDT_DIVIDEND_FEE_BP_KEY },
    });

    return this.parseBp(ConfigService.USDT_DIVIDEND_FEE_BP_KEY, config?.value);
  }

  async getSpaceUsdtPriceWei() {
    const config = await this.configRepository.findOne({
      where: { key: ConfigService.SPACE_USDT_PRICE_WEI_KEY },
    });

    return this.parsePositiveBigInt(
      ConfigService.SPACE_USDT_PRICE_WEI_KEY,
      config?.value,
    );
  }

  async getFreeMinerConfig() {
    const configMap = await this.getConfigMap([
      ConfigService.FREE_MINER_PRICE_WEI_KEY,
      ConfigService.FREE_MINER_CYCLE_REWARD_BP_KEY,
    ]);

    return {
      price: this.parsePositiveBigInt(
        ConfigService.FREE_MINER_PRICE_WEI_KEY,
        configMap.get(ConfigService.FREE_MINER_PRICE_WEI_KEY),
      ),
      cycleRewardBp: this.parseBp(
        ConfigService.FREE_MINER_CYCLE_REWARD_BP_KEY,
        configMap.get(ConfigService.FREE_MINER_CYCLE_REWARD_BP_KEY),
      ),
    };
  }

  async getFreeMinerCanInvite() {
    const config = await this.configRepository.findOne({
      where: { key: ConfigService.FREE_MINER_CAN_INVITE_KEY },
    });

    return this.parseBooleanLike(
      ConfigService.FREE_MINER_CAN_INVITE_KEY,
      config?.value,
    );
  }

  async getBuybackConfig() {
    const keys = [
      ConfigService.BUYBACK_ENABLED_KEY,
      ConfigService.BUYBACK_SELL_DEFAULT_PRICE_KEY,
      ConfigService.BUYBACK_SELL_TIER1_STEP_AMOUNT_KEY,
      ConfigService.BUYBACK_SELL_TIER1_STEP_DECREASE_KEY,
      ConfigService.BUYBACK_SELL_TIER1_END_AMOUNT_KEY,
      ConfigService.BUYBACK_SELL_TIER2_END_AMOUNT_KEY,
      ConfigService.BUYBACK_SELL_TIER2_STEP_AMOUNT_KEY,
      ConfigService.BUYBACK_SELL_TIER2_STEP_DECREASE_KEY,
      ConfigService.BUYBACK_SELL_DAILY_MAX_AMOUNT_KEY,
      ConfigService.BUYBACK_SELL_PRICE_RESET_DAYS_KEY,
      ConfigService.BUYBACK_SELL_TIER1_BURN_BP_KEY,
      ConfigService.BUYBACK_SELL_TIER2_BURN_BP_KEY,
      ConfigService.BUYBACK_SELL_TIER3_BURN_BP_KEY,
      ConfigService.BUYBACK_SELL_FIXED_PRICE_KEY,
      ConfigService.BUYBACK_SELL_FEE_BP_KEY,
      ConfigService.BUYBACK_MAKER_DEFAULT_PRICE_KEY,
      ConfigService.BUYBACK_MAKER_FIRST_STEP_AMOUNT_KEY,
      ConfigService.BUYBACK_MAKER_STEP_AMOUNT_KEY,
      ConfigService.BUYBACK_MAKER_STEP_INCREASE_KEY,
      ConfigService.BUYBACK_MAKER_FIRST_STEP_INCREASE_KEY,
      ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_ENABLED_KEY,
      ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_BP_KEY,
    ];
    const configMap = await this.getConfigMap(keys);

    const result = {
      enabled: this.parseBooleanLike(
        ConfigService.BUYBACK_ENABLED_KEY,
        configMap.get(ConfigService.BUYBACK_ENABLED_KEY),
      ),
      sellDefaultPrice: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_DEFAULT_PRICE_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_DEFAULT_PRICE_KEY),
      ),
      sellTier1StepAmount: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_TIER1_STEP_AMOUNT_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER1_STEP_AMOUNT_KEY),
      ),
      sellTier1StepDecrease: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_TIER1_STEP_DECREASE_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER1_STEP_DECREASE_KEY),
      ),
      sellTier1EndAmount: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_TIER1_END_AMOUNT_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER1_END_AMOUNT_KEY),
      ),
      sellTier2EndAmount: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_TIER2_END_AMOUNT_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER2_END_AMOUNT_KEY),
      ),
      sellTier2StepAmount: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_TIER2_STEP_AMOUNT_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER2_STEP_AMOUNT_KEY),
      ),
      sellTier2StepDecrease: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_TIER2_STEP_DECREASE_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER2_STEP_DECREASE_KEY),
      ),
      sellDailyMaxAmount: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_DAILY_MAX_AMOUNT_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_DAILY_MAX_AMOUNT_KEY),
      ),
      sellPriceResetDays: this.parsePositiveInteger(
        ConfigService.BUYBACK_SELL_PRICE_RESET_DAYS_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_PRICE_RESET_DAYS_KEY),
      ),
      sellTier1BurnBp: this.parseBp(
        ConfigService.BUYBACK_SELL_TIER1_BURN_BP_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER1_BURN_BP_KEY),
      ),
      sellTier2BurnBp: this.parseBp(
        ConfigService.BUYBACK_SELL_TIER2_BURN_BP_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER2_BURN_BP_KEY),
      ),
      sellTier3BurnBp: this.parseBp(
        ConfigService.BUYBACK_SELL_TIER3_BURN_BP_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_TIER3_BURN_BP_KEY),
      ),
      sellFixedPrice: this.parsePositiveBigInt(
        ConfigService.BUYBACK_SELL_FIXED_PRICE_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_FIXED_PRICE_KEY),
      ),
      sellFeeBp: this.parseBp(
        ConfigService.BUYBACK_SELL_FEE_BP_KEY,
        configMap.get(ConfigService.BUYBACK_SELL_FEE_BP_KEY),
      ),
      makerDefaultPrice: this.parsePositiveBigInt(
        ConfigService.BUYBACK_MAKER_DEFAULT_PRICE_KEY,
        configMap.get(ConfigService.BUYBACK_MAKER_DEFAULT_PRICE_KEY),
      ),
      makerFirstStepAmount: this.parsePositiveBigInt(
        ConfigService.BUYBACK_MAKER_FIRST_STEP_AMOUNT_KEY,
        configMap.get(ConfigService.BUYBACK_MAKER_FIRST_STEP_AMOUNT_KEY),
      ),
      makerStepAmount: this.parsePositiveBigInt(
        ConfigService.BUYBACK_MAKER_STEP_AMOUNT_KEY,
        configMap.get(ConfigService.BUYBACK_MAKER_STEP_AMOUNT_KEY),
      ),
      makerStepIncrease: this.parsePositiveBigInt(
        ConfigService.BUYBACK_MAKER_STEP_INCREASE_KEY,
        configMap.get(ConfigService.BUYBACK_MAKER_STEP_INCREASE_KEY),
      ),
      makerFirstStepIncrease: this.parsePositiveBigInt(
        ConfigService.BUYBACK_MAKER_FIRST_STEP_INCREASE_KEY,
        configMap.get(ConfigService.BUYBACK_MAKER_FIRST_STEP_INCREASE_KEY),
      ),
      makerFeeSubsidyEnabled: this.parseBooleanLike(
        ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_ENABLED_KEY,
        configMap.get(ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_ENABLED_KEY),
      ),
      makerFeeSubsidyBp: this.parseBp(
        ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_BP_KEY,
        configMap.get(ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_BP_KEY),
      ),
    };
    if (
      result.sellFixedPrice > result.sellDefaultPrice ||
      result.sellTier1EndAmount >= result.sellTier2EndAmount ||
      result.sellTier2EndAmount >= result.sellDailyMaxAmount ||
      result.sellTier1EndAmount % result.sellTier1StepAmount !== 0n ||
      (result.sellTier2EndAmount - result.sellTier1EndAmount) %
        result.sellTier2StepAmount !==
        0n
    ) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }
    return result;
  }

  async getBuybackPublicMakerTradesStartAt() {
    const config = await this.configRepository.findOne({
      where: { key: ConfigService.BUYBACK_PUBLIC_MAKER_TRADES_START_AT_KEY },
    });
    return this.parseNonNegativeInteger(
      ConfigService.BUYBACK_PUBLIC_MAKER_TRADES_START_AT_KEY,
      config?.value,
    );
  }

  async getDonationConfig() {
    const keys = [
      ConfigService.DONATION_ENABLED_KEY,
      ConfigService.DONATION_TICKET_PRICE_KEY,
      ConfigService.DONATION_MIN_TICKET_COUNT_KEY,
      ConfigService.DONATION_MIN_PARTICIPANT_COUNT_KEY,
      ConfigService.DONATION_INTERVAL_SECONDS_KEY,
      ConfigService.DONATION_REWARD_BP_KEY,
      ConfigService.DONATION_CONTRIBUTION_PER_SPACE_KEY,
    ];
    const values = await this.getConfigMap(keys);
    return {
      enabled: this.parseBooleanLike(
        ConfigService.DONATION_ENABLED_KEY,
        values.get(ConfigService.DONATION_ENABLED_KEY),
      ),
      ticketPrice: this.parsePositiveBigInt(
        ConfigService.DONATION_TICKET_PRICE_KEY,
        values.get(ConfigService.DONATION_TICKET_PRICE_KEY),
      ),
      minTicketCount: this.parsePositiveInteger(
        ConfigService.DONATION_MIN_TICKET_COUNT_KEY,
        values.get(ConfigService.DONATION_MIN_TICKET_COUNT_KEY),
      ),
      minParticipantCount: this.parsePositiveInteger(
        ConfigService.DONATION_MIN_PARTICIPANT_COUNT_KEY,
        values.get(ConfigService.DONATION_MIN_PARTICIPANT_COUNT_KEY),
      ),
      intervalSeconds: this.parsePositiveInteger(
        ConfigService.DONATION_INTERVAL_SECONDS_KEY,
        values.get(ConfigService.DONATION_INTERVAL_SECONDS_KEY),
      ),
      rewardBp: Number(
        this.parseBp(
          ConfigService.DONATION_REWARD_BP_KEY,
          values.get(ConfigService.DONATION_REWARD_BP_KEY),
        ),
      ),
      contributionPerSpace: this.parsePositiveBigInt(
        ConfigService.DONATION_CONTRIBUTION_PER_SPACE_KEY,
        values.get(ConfigService.DONATION_CONTRIBUTION_PER_SPACE_KEY),
      ),
    };
  }

  async getEcosystemQualificationConfig() {
    // Keep the existing keys so deployment does not change stored settings.
    const values = await this.getConfigMap([
      ConfigService.DONATION_ENABLED_KEY,
      ConfigService.DONATION_MARKET_MAKER_PRICE_KEY,
    ]);
    return {
      enabled: this.parseBooleanLike(
        ConfigService.DONATION_ENABLED_KEY,
        values.get(ConfigService.DONATION_ENABLED_KEY),
      ),
      marketMakerContributionPrice: this.parsePositiveBigInt(
        ConfigService.DONATION_MARKET_MAKER_PRICE_KEY,
        values.get(ConfigService.DONATION_MARKET_MAKER_PRICE_KEY),
      ),
    };
  }

  async getDividendRules(
    category: DividendRuleCategory,
    token: AccountBalanceLogToken,
  ) {
    const rules = await this.dividendRuleRepository.find({
      where: {
        category,
        token,
      },
      order: {
        level: 'ASC',
      },
    });

    return rules.map((rule) => ({
      level: rule.level,
      bp: BigInt(rule.bp),
    }));
  }

  private getDefaultConfigs(): Array<
    Pick<Config, 'key' | 'value' | 'desc' | 'isAdminEditable'>
  > {
    const timezoneOffsetSeconds = 8 * 60 * 60;
    const now = Math.floor(Date.now() / 1000);
    const shanghaiTodayStart =
      Math.floor((now + timezoneOffsetSeconds) / 86400) * 86400 -
      timezoneOffsetSeconds;
    return [
      {
        key: ConfigService.VIP_FEE_BP_KEY,
        value: '1200',
        desc: '提现时给 VIP 的手续费分红比例，单位 BP，10000 表示 100%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.NODE_FEE_BP_KEY,
        value: '300',
        desc: '提现时给节点的手续费分红比例，单位 BP，10000 表示 100%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.INIT_CYCLE_SECONDS_KEY,
        value: (35 * 86400).toString(),
        desc: '矿机初始周期，单位秒；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.MINER_REWARD_START_AT_KEY,
        value: '1783530000',
        desc: '矿机奖励统一开始时间，秒级时间戳，0 表示立即开始；购买/领取时会写入矿机时间，不建议在已有矿机创建后修改，产矿开始后禁止修改',
        isAdminEditable: false,
      },
      {
        key: ConfigService.MAX_CYCLE_SECONDS_KEY,
        value: (120 * 86400).toString(),
        desc: '矿机最大周期，单位秒；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.MINER_EXTENDED_PER_CYCLE_SECONDS_KEY,
        value: (5 * 86400).toString(),
        desc: '矿机周期到期后每次延长时间，单位秒；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.CYCLE_REWARD_BP_KEY,
        value: '4000',
        desc: '矿机周期奖励比例，单位 BP，10000 表示 100%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.FEE_EXEMPT_MIN_NODE_LEVEL_KEY,
        value: '4',
        desc: '申请做市商要求的节点等级，必须等于该值；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.FEE_EXEMPT_MIN_VIP_LEVEL_KEY,
        value: '3',
        desc: '申请做市商所需最低有效 VIP 等级；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.USDT_DIVIDEND_FEE_BP_KEY,
        value: '1000',
        desc: 'USDT 分红手续费比例，单位 BP，10000 表示 100%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.COMMISSION_MID_MINER_PRICE_WEI_KEY,
        value: '1000000000000000000000',
        desc: '佣金等级中价值直推矿机价格门槛，单位 wei；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.COMMISSION_HIGH_MINER_PRICE_WEI_KEY,
        value: '3000000000000000000000',
        desc: '佣金等级高价值直推矿机价格门槛，单位 wei；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.TEAM_REWARD_BP_KEY,
        value: '1000',
        desc: '团队加速奖励上限比例，单位 BP，10000 表示 100%；实际释放受贡献值燃烧池限制',
        isAdminEditable: true,
      },
      {
        key: ConfigService.CONTRIBUTION_ACCELERATION_RATIO_KEY,
        value: '4000000000000000000',
        desc: '每消耗1贡献值可加速的SPACE，18位精度，默认4；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.VIP_V1_MARKET_THRESHOLD_WEI_KEY,
        value: '10000000000000000000000',
        desc: 'VIP1 直推市场业绩门槛，单位 wei；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.SPACE_USDT_PRICE_WEI_KEY,
        value: '500000000000000000',
        desc: 'USDT购买矿机时SPACE 价格，单位 USDT wei，500000000000000000 表示 1 SPACE = 0.5 USDT；只影响后续 USDT 购买签名，不影响已生成签名',
        isAdminEditable: true,
      },
      {
        key: ConfigService.FREE_MINER_PRICE_WEI_KEY,
        value: '40000000000000000000',
        desc: '免费矿机收益计算本金，单位 wei；已有免费矿机 price 和 rewardPerSecond 不会自动重算，不建议在已有用户领取后修改',
        isAdminEditable: false,
      },
      {
        key: ConfigService.FREE_MINER_CYCLE_REWARD_BP_KEY,
        value: '8000',
        desc: '免费矿机周期奖励比例，单位 BP，10000 表示 100%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.FREE_MINER_CAN_INVITE_KEY,
        value: '1',
        desc: '免费矿机是否可以邀请，1 表示可以，0 表示不可以；付费矿机邀请不受影响',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_ENABLED_KEY,
        value: '0',
        desc: '回购功能开关，1开启，0关闭；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_DEFAULT_PRICE_KEY,
        value: '200000000000000000',
        desc: '用户卖出SPACE每日默认价格，USDT wei；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER1_STEP_AMOUNT_KEY,
        value: '100000000000000000000',
        desc: '用户卖出第一阶段每档SPACE数量，默认100 SPACE；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER1_STEP_DECREASE_KEY,
        value: '10000000000000000',
        desc: '用户卖出价格每档下降数量，USDT wei；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER1_END_AMOUNT_KEY,
        value: '1000000000000000000000',
        desc: '用户卖出第一阶段结束累计量，默认1000 SPACE；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER2_END_AMOUNT_KEY,
        value: '10000000000000000000000',
        desc: '用户卖出第二阶段结束累计量，默认10000 SPACE；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER2_STEP_AMOUNT_KEY,
        value: '1000000000000000000000',
        desc: '用户卖出第二阶段每档SPACE数量，默认1000 SPACE；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER2_STEP_DECREASE_KEY,
        value: '10000000000000000',
        desc: '用户卖出第二阶段每档降价，默认0.01 USDT；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_DAILY_MAX_AMOUNT_KEY,
        value: '30000000000000000000000',
        desc: '全平台每日最大用户卖出数量，默认30000 SPACE；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_PRICE_RESET_DAYS_KEY,
        value: '10',
        desc: '用户卖出价格与销毁档位累计周期天数，默认10天；周期到期后恢复默认价格',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER1_BURN_BP_KEY,
        value: '2500',
        desc: '用户卖出第一阶段待销毁比例，默认25%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER2_BURN_BP_KEY,
        value: '5000',
        desc: '用户卖出第二阶段待销毁比例，默认50%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_TIER3_BURN_BP_KEY,
        value: '8000',
        desc: '用户卖出固定价格阶段待销毁比例，默认80%；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_FIXED_PRICE_KEY,
        value: '50000000000000000',
        desc: '用户卖出固定价格，默认0.05 USDT；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_SELL_FEE_BP_KEY,
        value: '1000',
        desc: '用户卖出SPACE手续费比例，单位BP，1000表示10%；手续费留在回购池',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_MAKER_DEFAULT_PRICE_KEY,
        value: '400000000000000000',
        desc: '做市商买入SPACE每日默认价格，默认0.4 USDT；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_MAKER_FIRST_STEP_AMOUNT_KEY,
        value: '1000000000000000000000',
        desc: '做市商首次涨价累计数量，默认1000 SPACE；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_MAKER_STEP_AMOUNT_KEY,
        value: '2000000000000000000000',
        desc: '做市商首次涨价后每档累计数量，默认2000 SPACE；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_MAKER_STEP_INCREASE_KEY,
        value: '10000000000000000',
        desc: '做市商买入首档后每档上涨数量，默认0.01 USDT；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_MAKER_FIRST_STEP_INCREASE_KEY,
        value: '200000000000000000',
        desc: '做市商累计买入达到首档后的首次涨价，默认0.2 USDT；',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_ENABLED_KEY,
        value: '1',
        desc: '做市商购买手续费补贴开关，1开启，0关闭',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_MAKER_FEE_SUBSIDY_BP_KEY,
        value: '1000',
        desc: '做市商购买额外SPACE补贴比例，单位BP，1000表示10%',
        isAdminEditable: true,
      },
      {
        key: ConfigService.BUYBACK_PUBLIC_MAKER_TRADES_START_AT_KEY,
        value: shanghaiTodayStart.toString(),
        desc: '用户端公开做市商买入记录的起始时间，秒级时间戳；默认部署当天北京时间00:00',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_ENABLED_KEY,
        value: '0',
        desc: 'SPACE捐赠生态开关，1开启，0关闭',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_TICKET_PRICE_KEY,
        value: '10000000000000000000',
        desc: '每份捐赠凭证价格，SPACE wei，默认10 SPACE',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_MIN_TICKET_COUNT_KEY,
        value: '5',
        desc: '回馈结算最低凭证数量，默认5',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_MIN_PARTICIPANT_COUNT_KEY,
        value: '2',
        desc: '回馈结算最低参与人数，默认2',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_INTERVAL_SECONDS_KEY,
        value: '28800',
        desc: '捐赠回馈检查周期秒数，默认8小时，北京时间04:00、12:00、20:00',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_REWARD_BP_KEY,
        value: '5000',
        desc: '捐赠总额用于回馈的比例，默认50%',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_CONTRIBUTION_PER_SPACE_KEY,
        value: '500000000000000000',
        desc: '每捐赠1 SPACE获得的贡献值，贡献值wei，默认0.5',
        isAdminEditable: true,
      },
      {
        key: ConfigService.DONATION_MARKET_MAKER_PRICE_KEY,
        value: '2000000000000000000000',
        desc: '兑换永久做市商申请资格所需贡献值，默认2000',
        isAdminEditable: true,
      },
    ];
  }

  private async initDividendRules(manager: EntityManager) {
    const currentTimestamp = Math.floor(Date.now() / 1000);
    const rules = [
      {
        category: DividendRuleCategory.Vip,
        token: AccountBalanceLogToken.Space,
        level: 1,
        bp: 3000,
        createdAt: currentTimestamp,
        updatedAt: currentTimestamp,
      },
      {
        category: DividendRuleCategory.Vip,
        token: AccountBalanceLogToken.Space,
        level: 2,
        bp: 2500,
        createdAt: currentTimestamp,
        updatedAt: currentTimestamp,
      },
      {
        category: DividendRuleCategory.Vip,
        token: AccountBalanceLogToken.Space,
        level: 3,
        bp: 2000,
        createdAt: currentTimestamp,
        updatedAt: currentTimestamp,
      },
      {
        category: DividendRuleCategory.Vip,
        token: AccountBalanceLogToken.Space,
        level: 4,
        bp: 1500,
        createdAt: currentTimestamp,
        updatedAt: currentTimestamp,
      },
      {
        category: DividendRuleCategory.Vip,
        token: AccountBalanceLogToken.Space,
        level: 5,
        bp: 1000,
        createdAt: currentTimestamp,
        updatedAt: currentTimestamp,
      },
      ...[AccountBalanceLogToken.Space, AccountBalanceLogToken.Usdt].flatMap(
        (token) => [
          {
            category: DividendRuleCategory.Node,
            token,
            level: 1,
            bp: 4500,
            createdAt: currentTimestamp,
            updatedAt: currentTimestamp,
          },
          {
            category: DividendRuleCategory.Node,
            token,
            level: 2,
            bp: 3000,
            createdAt: currentTimestamp,
            updatedAt: currentTimestamp,
          },
          {
            category: DividendRuleCategory.Node,
            token,
            level: 3,
            bp: 1500,
            createdAt: currentTimestamp,
            updatedAt: currentTimestamp,
          },
          {
            category: DividendRuleCategory.Node,
            token,
            level: 4,
            bp: 1000,
            createdAt: currentTimestamp,
            updatedAt: currentTimestamp,
          },
        ],
      ),
    ];
    const dividendRuleRepository = manager.getRepository(DividendRule);
    const existingRules = await dividendRuleRepository.find({
      where: rules.map((rule) => ({
        category: rule.category,
        token: rule.token,
        level: rule.level,
      })),
      select: {
        category: true,
        token: true,
        level: true,
      },
    });
    const existingRuleKeys = new Set(
      existingRules.map(
        (rule) => `${rule.category}:${rule.token}:${rule.level}`,
      ),
    );
    const missingRules = rules.filter(
      (rule) =>
        !existingRuleKeys.has(`${rule.category}:${rule.token}:${rule.level}`),
    );

    if (missingRules.length > 0) {
      await dividendRuleRepository.insert(missingRules);
    }
  }

  private async getConfigMap(keys: string[]) {
    const configs = await this.configRepository.find({
      where: { key: In(keys) },
    });

    return new Map(configs.map((config) => [config.key, config.value]));
  }

  private parseBp(key: string, value?: string) {
    if (value === undefined) {
      throw new CustomException('CONFIG_NOT_FOUND', 500);
    }

    if (!/^\d+$/.test(value)) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }

    const bp = BigInt(value);
    if (bp > 10000n) {
      throw new CustomException('CONFIG_EXCEEDS_LIMIT', 500);
    }

    return bp;
  }

  private parsePositiveInteger(key: string, value?: string) {
    if (value === undefined) {
      throw new CustomException('CONFIG_NOT_FOUND', 500);
    }

    if (!/^\d+$/.test(value)) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }

    return parsed;
  }

  private parseNonNegativeInteger(key: string, value?: string) {
    if (value === undefined) {
      throw new CustomException('CONFIG_NOT_FOUND', 500);
    }

    if (!/^\d+$/.test(value)) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }

    return parsed;
  }

  private parsePositiveBigInt(key: string, value?: string) {
    if (value === undefined) {
      throw new CustomException('CONFIG_NOT_FOUND', 500);
    }

    if (!/^\d+$/.test(value)) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }

    const parsed = BigInt(value);
    if (parsed <= 0n) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }

    return parsed;
  }

  private parseBooleanLike(key: string, value?: string) {
    if (value === undefined) {
      throw new CustomException('CONFIG_NOT_FOUND', 500);
    }

    if (value === '1') {
      return true;
    }

    if (value === '0') {
      return false;
    }

    throw new CustomException('INVALID_CONFIG_FORMAT', 500);
  }

  private parseAddress(key: string, value?: string) {
    if (value === undefined) {
      throw new CustomException('CONFIG_NOT_FOUND', 500);
    }
    if (!isAddress(value)) {
      throw new CustomException('INVALID_CONFIG_FORMAT', 500);
    }
    return value.toLowerCase();
  }
}

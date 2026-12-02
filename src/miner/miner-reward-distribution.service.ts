import { Injectable, Logger } from '@nestjs/common';
import { DataSource, LessThanOrEqual, QueryFailedError } from 'typeorm';
import { ConfigService } from 'src/config/config.service';
import { AccountMiner } from './entities/account-miner.entity';
import { FreeMiner } from './entities/free-miner.entity';
import { computeCycleEndAt } from './utils/cycle.util';

type PostgresDriverError = {
  code?: string;
  detail?: string;
  hint?: string;
  where?: string;
  schema?: string;
  table?: string;
  column?: string;
  constraint?: string;
  routine?: string;
};

@Injectable()
export class MinerRewardDistributionService {
  private readonly logger = new Logger(MinerRewardDistributionService.name);
  private readonly maxAttempts = 3;

  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  async run() {
    const startedAt = Date.now();
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        const result = await this.runOnce();
        const completedAt = Date.now();
        return {
          ...result,
          startedAt: Math.floor(startedAt / 1000),
          completedAt: Math.floor(completedAt / 1000),
          durationMs: completedAt - startedAt,
          attempts: attempt,
        };
      } catch (error) {
        if (!this.isDeadlock(error)) {
          throw error;
        }
        const canRetry = attempt < this.maxAttempts;
        const delayMs = canRetry
          ? 1_000 + Math.floor(Math.random() * 2_001)
          : undefined;
        this.logDeadlock(error, attempt, delayMs);
        if (!canRetry) {
          throw error;
        }
        this.logger.warn(
          `奖励发放死锁事务已回滚，${delayMs}ms 后进行第 ${attempt + 1} 次尝试`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
    throw new Error('REWARD_DISTRIBUTION_RETRY_EXHAUSTED');
  }

  private async runOnce() {
    const currentTimestamp = Math.floor(Date.now() / 1000);
    return this.dataSource.transaction(async (manager) => {
      await manager.query('CALL distribute_miner_rewards()');
      await manager.query('CALL distribute_free_miner_rewards()');

      const accountMinerRepository = manager.getRepository(AccountMiner);
      const list = await accountMinerRepository
        .createQueryBuilder('am')
        .leftJoinAndSelect('am.miner', 'miner')
        .where('am.produced_reward < am.expected_reward')
        .andWhere('am.cycle_end_at <= :currentTimestamp', { currentTimestamp })
        .getMany();
      const cycleConfig = await this.configService.getMinerCycleConfig();
      for (const accountMiner of list) {
        accountMiner.cycle = Math.min(
          accountMiner.cycle + cycleConfig.minerExtendedPerCycle,
          cycleConfig.maxCycle,
        );
        accountMiner.cycleEndAt = computeCycleEndAt(
          currentTimestamp,
          accountMiner.cycle,
        );
        accountMiner.rewardPerSecond = (
          (BigInt(accountMiner.miner.price) * cycleConfig.cycleRewardBp) /
          10000n /
          BigInt(accountMiner.cycle)
        ).toString();
      }
      await accountMinerRepository.save(list);

      const freeMinerRepository = manager.getRepository(FreeMiner);
      const freeMinerList = await freeMinerRepository.find({
        where: { cycleEndAt: LessThanOrEqual(currentTimestamp) },
      });
      const freeMinerConfig = await this.configService.getFreeMinerConfig();
      const activeFreeMinerList = freeMinerList.filter(
        (freeMiner) =>
          BigInt(freeMiner.producedReward) < BigInt(freeMiner.expectedReward),
      );
      for (const freeMiner of activeFreeMinerList) {
        freeMiner.cycle = Math.min(
          freeMiner.cycle + cycleConfig.minerExtendedPerCycle,
          cycleConfig.maxCycle,
        );
        freeMiner.cycleEndAt = computeCycleEndAt(
          currentTimestamp,
          freeMiner.cycle,
        );
        freeMiner.rewardPerSecond = (
          (BigInt(freeMiner.price) * freeMinerConfig.cycleRewardBp) /
          10000n /
          BigInt(freeMiner.cycle)
        ).toString();
      }
      await freeMinerRepository.save(activeFreeMinerList);

      return {
        rewardCalculatedAt: currentTimestamp,
        extendedMinerCount: list.length,
        extendedFreeMinerCount: activeFreeMinerList.length,
      };
    });
  }

  private isDeadlock(error: unknown): error is QueryFailedError {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string }).code === '40P01'
    );
  }

  private logDeadlock(
    error: QueryFailedError,
    attempt: number,
    retryDelayMs?: number,
  ) {
    const driverError = error.driverError as PostgresDriverError;
    const fields = [
      `奖励发放检测到数据库死锁`,
      `attempt=${attempt}/${this.maxAttempts}`,
      `retryDelayMs=${retryDelayMs ?? 'none'}`,
      `code=${driverError.code ?? '-'}`,
      `detail=${this.logValue(driverError.detail)}`,
      `hint=${this.logValue(driverError.hint)}`,
      `where=${this.logValue(driverError.where)}`,
      `schema=${driverError.schema ?? '-'}`,
      `table=${driverError.table ?? '-'}`,
      `column=${driverError.column ?? '-'}`,
      `constraint=${driverError.constraint ?? '-'}`,
      `routine=${driverError.routine ?? '-'}`,
      `query=${this.logValue(error.query)}`,
      `parameters=${this.logValue(error.parameters)}`,
    ];
    this.logger.error(fields.join(' '), error.stack);
  }

  private logValue(value: unknown) {
    if (value === undefined || value === null) return '-';
    let normalized: string;
    if (typeof value === 'string') {
      normalized = value;
    } else {
      try {
        normalized = JSON.stringify(value, (_, item: unknown) =>
          typeof item === 'bigint' ? item.toString() : item,
        );
      } catch {
        normalized = '[unserializable]';
      }
    }
    const singleLine = normalized.replace(/\s+/g, ' ').trim();
    return JSON.stringify(
      singleLine.length > 1_500
        ? `${singleLine.slice(0, 1_497)}...`
        : singleLine,
    );
  }
}

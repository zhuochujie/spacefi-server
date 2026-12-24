import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { Account } from 'src/account/entities/account.entity';
import { ContributionLogType } from './contribution.enums';
import { ContributionLog } from './entities/contribution-log.entity';
import {
  ContributionBurnLog,
  ContributionBurnLogType,
} from './entities/contribution-burn-log.entity';
import { ContributionBurnState } from './entities/contribution-burn-state.entity';

const BALANCE_LIMIT = 10n ** 28n;

@Injectable()
export class ContributionService {
  constructor(private readonly dataSource: DataSource) {}

  // All games grant contribution inside their own business transaction. The
  // donation-specific log type is retained for compatibility with old ledgers.
  grantGamePoints(
    manager: EntityManager,
    accountId: number,
    amount: bigint,
    source: {
      referenceType: string;
      referenceId: number;
      type?: ContributionLogType.DonationTicketPurchase;
    },
    createdAt = Math.floor(Date.now() / 1000),
  ) {
    if (amount < 0n) throw new BadRequestException('INVALID_AMOUNT');
    return this.adjustBalance(manager, accountId, amount, {
      ...source,
      type: source.type ?? ContributionLogType.GameReward,
      createdAt,
    });
  }

  async adjustBalance(
    manager: EntityManager,
    accountId: number,
    delta: bigint,
    source: {
      type: ContributionLogType;
      referenceType: string;
      referenceId: number;
      createdAt: number;
    },
  ) {
    const repository = manager.getRepository(Account);
    const account = await repository.findOne({
      where: { id: accountId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
    const before = account.contributionBalance;
    const after = BigInt(before) + delta;
    if (after < 0n) throw new ConflictException('INSUFFICIENT_CONTRIBUTION');
    if (after >= BALANCE_LIMIT)
      throw new ConflictException('CONTRIBUTION_BALANCE_LIMIT');
    await repository.update(accountId, {
      contributionBalance: after.toString(),
    });
    await manager.getRepository(ContributionLog).save({
      ...source,
      accountId,
      amount: delta.toString(),
      balanceBefore: before,
      balanceAfter: after.toString(),
    });
    return after.toString();
  }

  async transferContribution(
    accountId: number,
    toAddress: string,
    amount: string,
  ) {
    if (!/^[1-9]\d{0,27}$/.test(amount))
      throw new BadRequestException('INVALID_AMOUNT');
    const value = BigInt(amount);
    return this.dataSource.transaction(async (manager) => {
      // Always acquire the two account locks in id order, even for reciprocal transfers.
      const accounts = await manager.query<
        {
          id: number;
          address: string;
          contributionBalance: string;
          isFrozen: boolean;
        }[]
      >(
        `SELECT id, address, contribution_balance::text AS "contributionBalance",
                is_frozen AS "isFrozen"
         FROM account WHERE id = $1 OR address = $2 ORDER BY id FOR UPDATE`,
        [accountId, toAddress],
      );
      const sender = accounts.find((account) => account.id === accountId);
      const receiver = accounts.find(
        (account) => account.address === toAddress,
      );
      if (!sender) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      if (sender.isFrozen) throw new ForbiddenException('ACCOUNT_FROZEN');
      if (!receiver) throw new NotFoundException('TARGET_ACCOUNT_NOT_FOUND');
      if (sender.id === receiver.id)
        throw new BadRequestException('CANNOT_TRANSFER_TO_SELF');
      const senderAfter = BigInt(sender.contributionBalance) - value;
      if (senderAfter < 0n)
        throw new ConflictException('INSUFFICIENT_CONTRIBUTION');
      const receiverAfter = BigInt(receiver.contributionBalance) + value;
      if (receiverAfter >= BALANCE_LIMIT)
        throw new ConflictException('CONTRIBUTION_BALANCE_LIMIT');
      const accountRepository = manager.getRepository(Account);
      await accountRepository.update(sender.id, {
        contributionBalance: senderAfter.toString(),
      });
      await accountRepository.update(receiver.id, {
        contributionBalance: receiverAfter.toString(),
      });
      const now = Math.floor(Date.now() / 1000);
      await manager.getRepository(ContributionLog).save([
        {
          accountId: sender.id,
          type: ContributionLogType.TransferOut,
          amount: (-value).toString(),
          balanceBefore: sender.contributionBalance,
          balanceAfter: senderAfter.toString(),
          referenceType: 'account',
          referenceId: receiver.id,
          createdAt: now,
        },
        {
          accountId: receiver.id,
          type: ContributionLogType.TransferIn,
          amount: value.toString(),
          balanceBefore: receiver.contributionBalance,
          balanceAfter: receiverAfter.toString(),
          referenceType: 'account',
          referenceId: sender.id,
          createdAt: now,
        },
      ]);
      return { contributionBalance: senderAfter.toString() };
    });
  }

  async transferToBurnPool(accountId: number, amount: string) {
    if (!/^[1-9]\d{0,27}$/.test(amount))
      throw new BadRequestException('INVALID_AMOUNT');
    const value = BigInt(amount);
    return this.dataSource.transaction(async (manager) => {
      const accounts = manager.getRepository(Account);
      const account = await accounts.findOne({
        where: { id: accountId },
        select: {
          id: true,
          isFrozen: true,
          contributionBalance: true,
          contributionBurnBalance: true,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      if (account.isFrozen) throw new ForbiddenException('ACCOUNT_FROZEN');
      const availableBefore = BigInt(account.contributionBalance);
      const poolBefore = BigInt(account.contributionBurnBalance);
      const availableAfter = availableBefore - value;
      const poolAfter = poolBefore + value;
      if (availableAfter < 0n)
        throw new ConflictException('INSUFFICIENT_CONTRIBUTION');
      if (poolAfter >= BALANCE_LIMIT)
        throw new ConflictException('CONTRIBUTION_BALANCE_LIMIT');
      const now = Math.floor(Date.now() / 1000);
      const poolLog = await manager.getRepository(ContributionBurnLog).save({
        accountId,
        type: ContributionBurnLogType.TransferIn,
        amount,
        balanceBefore: poolBefore.toString(),
        balanceAfter: poolAfter.toString(),
        acceleratedSpace: '0',
        createdAt: now,
      });
      await manager.getRepository(ContributionLog).save({
        accountId,
        type: ContributionLogType.BurnPoolTransferOut,
        amount: (-value).toString(),
        balanceBefore: availableBefore.toString(),
        balanceAfter: availableAfter.toString(),
        referenceType: 'contribution_burn_log',
        referenceId: poolLog.id,
        createdAt: now,
      });
      await accounts.update(accountId, {
        contributionBalance: availableAfter.toString(),
        contributionBurnBalance: poolAfter.toString(),
      });
      return {
        contributionBalance: availableAfter.toString(),
        contributionBurnBalance: poolAfter.toString(),
      };
    });
  }

  async getBurnPoolLogs(accountId: number, page: number, pageSize: number) {
    return this.dataSource.transaction('REPEATABLE READ', async manager => {
      const account = await manager.getRepository(Account).findOne({
        where: { id: accountId },
        select: { id: true, contributionBurnBalance: true },
      });
      if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      const [list, total] = await manager.getRepository(ContributionBurnLog).findAndCount({
        where: { accountId },
        order: { createdAt: 'DESC', id: 'DESC' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
      return { contributionBurnBalance: account.contributionBurnBalance, list, total, page, pageSize };
    });
  }

  async getBurnState() {
    const state = await this.dataSource.getRepository(ContributionBurnState).findOneBy({ id: 1 });
    if (!state) throw new NotFoundException('CONTRIBUTION_BURN_STATE_NOT_FOUND');
    return { pendingBurnContribution: state.pendingBurnContribution, updatedAt: state.updatedAt };
  }

  async getContributionLogs(accountId: number, page: number, pageSize: number) {
    const [list, total] = await this.dataSource
      .getRepository(ContributionLog)
      .findAndCount({
        where: { accountId },
        order: { createdAt: 'DESC', id: 'DESC' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
    const counterpartyIds = [
      ...new Set(
        list
          .filter(
            (log) =>
              log.referenceType === 'account' &&
              log.referenceId !== null &&
              (log.type === ContributionLogType.TransferIn ||
                log.type === ContributionLogType.TransferOut),
          )
          .map((log) => log.referenceId!),
      ),
    ];
    if (!counterpartyIds.length) return { list, total, page, pageSize };
    const accounts = await this.dataSource.getRepository(Account).find({
      where: { id: In(counterpartyIds) },
      select: { id: true, address: true },
    });
    const addresses = new Map(
      accounts.map((account) => [account.id, account.address]),
    );
    return {
      list: list.map((log) => ({
        ...log,
        counterpartyAddress:
          log.referenceType === 'account' && log.referenceId !== null
            ? (addresses.get(log.referenceId) ?? null)
            : null,
      })),
      total,
      page,
      pageSize,
    };
  }
}

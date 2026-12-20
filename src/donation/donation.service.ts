import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { Account } from 'src/account/entities/account.entity';
import {
  AccountBalanceLog,
  AccountBalanceLogToken,
  AccountBalanceLogType,
} from 'src/account/entities/account-balance-log.entity';
import { ConfigService } from 'src/config/config.service';
import {
  ContributionLogType,
  DonationBurnLogType,
  DonationRoundStatus,
} from './donation.enums';
import { ContributionLog } from './entities/contribution-log.entity';
import { DonationBurnLog } from './entities/donation-burn-log.entity';
import { DonationRound } from './entities/donation-round.entity';
import { DonationState } from './entities/donation-state.entity';
import { DonationTicket } from './entities/donation-ticket.entity';
import { MarketMakerContributionQualification } from './entities/market-maker-contribution-qualification.entity';
import { MarketMakerWhitelist } from 'src/account/entities/market-maker-whitelist.entity';
import type { DonationTicketPageQueryDto } from './dto/donation-page-query.dto';
import { donationPurchaseError, nextDonationSettlementAt } from './donation-schedule.util';

const calculateRewardPool = (total: bigint, rewardBp: number) =>
  (total * BigInt(rewardBp)) / 10_000n;

@Injectable()
export class DonationService {
  private readonly logger = new Logger(DonationService.name);
  private readonly ticketCharacters = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  private readonly wei = 10n ** 18n;

  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  async initializeDefaults() {
    await this.dataSource
      .getRepository(DonationState)
      .upsert({ id: 1, updatedAt: Math.floor(Date.now() / 1000) }, ['id']);
  }

  async getOverview(accountId: number) {
    const config = await this.configService.getDonationConfig();
    return this.dataSource.transaction(async (manager) => {
      const round = await this.getOrCreateOpenRound(manager, config);
      const account = await manager.getRepository(Account).findOne({
        where: { id: accountId },
      });
      if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      const qualification = await manager
        .getRepository(MarketMakerContributionQualification)
        .exists({ where: { accountId } });
      const eligibility =
        await this.configService.getMarketMakerEligibilityConfig();
      const canApplyMarketMaker =
        qualification ||
        account.nodeLevel === eligibility.nodeLevel ||
        Math.max(account.vipLevel, account.manualVipLevel) >=
          eligibility.vipLevel ||
        (await manager
          .getRepository(MarketMakerWhitelist)
          .exists({ where: { accountId } }));
      return {
        enabled: config.enabled,
        round: this.serializeRound(round),
        balance: account.balance,
        contributionBalance: account.contributionBalance,
        contributionPerSpace: config.contributionPerSpace.toString(),
        marketMakerContributionPrice:
          config.marketMakerContributionPrice.toString(),
        hasMarketMakerQualification: qualification,
        canApplyMarketMaker,
        isMarketMaker: account.isMarketMaker,
      };
    });
  }

  async purchaseTickets(accountId: number, quantity: number) {
    const config = await this.configService.getDonationConfig();
    if (!config.enabled) throw new ForbiddenException('DONATION_DISABLED');
    return this.dataSource.transaction(async (manager) => {
      const round = await this.getOrCreateOpenRound(manager, config);
      const earlyError = donationPurchaseError(Math.floor(Date.now() / 1000), round.scheduledAt);
      if (earlyError) throw new ConflictException(earlyError);
      const account = await manager.getRepository(Account).findOne({
        where: { id: accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      const totalAmount = BigInt(round.ticketPrice) * BigInt(quantity);
      if (BigInt(account.balance) < totalAmount)
        throw new ConflictException('INSUFFICIENT_BALANCE');
      const hadTicket = await manager.getRepository(DonationTicket).exists({
        where: { roundId: round.id, accountId },
      });
      // Recheck after obtaining the account lock, before any debit or ticket creation.
      const now = Math.floor(Date.now() / 1000);
      const purchaseError = donationPurchaseError(now, round.scheduledAt);
      if (purchaseError) throw new ConflictException(purchaseError);
      const tickets = Array.from({ length: quantity }, () =>
        manager.getRepository(DonationTicket).create({
          roundId: round.id,
          accountId,
          ticketNumber: this.createTicketNumber(),
          price: round.ticketPrice,
          createdAt: now,
        }),
      );
      const balanceBefore = account.balance;
      const contributionBefore = account.contributionBalance;
      const contributionAmount =
        (totalAmount * config.contributionPerSpace) / this.wei;
      account.balance = (BigInt(account.balance) - totalAmount).toString();
      account.contributionBalance = (
        BigInt(account.contributionBalance) + contributionAmount
      ).toString();
      round.ticketCount += quantity;
      if (!hadTicket) round.participantCount += 1;
      round.totalSpaceAmount = (
        BigInt(round.totalSpaceAmount) + totalAmount
      ).toString();
      round.status = DonationRoundStatus.Open;
      round.updatedAt = now;
      await manager.save([account, round]);
      const savedTickets = await manager
        .getRepository(DonationTicket)
        .save(tickets);
      await manager.getRepository(AccountBalanceLog).save({
        accountId,
        type: AccountBalanceLogType.Donation,
        token: AccountBalanceLogToken.Space,
        amount: (-totalAmount).toString(),
        balanceBefore,
        balanceAfter: account.balance,
        createdAt: now,
      });
      await manager.getRepository(ContributionLog).save({
        accountId,
        type: ContributionLogType.DonationTicketPurchase,
        amount: contributionAmount.toString(),
        balanceBefore: contributionBefore,
        balanceAfter: account.contributionBalance,
        referenceType: 'donation_round',
        referenceId: round.id,
        createdAt: now,
      });
      return {
        round: this.serializeRound(round),
        tickets: savedTickets.map((ticket) => ticket.ticketNumber),
        balance: account.balance,
        contributionAmount: contributionAmount.toString(),
        contributionBalance: account.contributionBalance,
      };
    });
  }

  async getMyTickets(
    accountId: number,
    { page, pageSize, roundId, scope }: DonationTicketPageQueryDto,
  ) {
    const query = this.dataSource
      .getRepository(DonationTicket)
      .createQueryBuilder('ticket')
      .where('ticket.accountId = :accountId', { accountId })
      .orderBy('ticket.createdAt', 'DESC')
      .addOrderBy('ticket.id', 'DESC')
      .offset((page - 1) * pageSize)
      .limit(pageSize);
    if (roundId !== undefined) {
      query.andWhere('ticket.roundId = :roundId', { roundId });
    }
    if (scope === 'history') {
      query
        .innerJoin(DonationRound, 'round', 'round.id = ticket.roundId')
        .andWhere('round.status = :settled', {
          settled: DonationRoundStatus.Settled,
        });
    }
    const [list, total] = await query.getManyAndCount();
    if (scope === 'history' && list.length > 0) {
      const winningRounds = await this.dataSource
        .getRepository(DonationRound)
        .find({
          select: { selectedTicketId: true },
          where: {
            status: DonationRoundStatus.Settled,
            selectedTicketId: In(list.map((ticket) => ticket.id)),
          },
        });
      const winningTicketIds = new Set(
        winningRounds.map((round) => round.selectedTicketId),
      );
      return {
        list: list.map((ticket) => ({
          ...ticket,
          isWinner: winningTicketIds.has(ticket.id),
        })),
        total,
        page,
        pageSize,
      };
    }
    return { list, total, page, pageSize };
  }

  async getContributionLogs(accountId: number, page: number, pageSize: number) {
    const [list, total] = await this.dataSource.getRepository(ContributionLog).findAndCount({
      where: { accountId },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { list, total, page, pageSize };
  }

  async getRoundResult(id: number) {
    const round = await this.dataSource.getRepository(DonationRound).findOneBy({ id });
    if (!round) return null;
    const settled = round.status === DonationRoundStatus.Settled;
    const winner = settled && round.selectedAccountId !== null
      ? await this.dataSource.getRepository(Account).findOne({
          where: { id: round.selectedAccountId },
          select: { address: true },
        })
      : null;
    return {
      id: round.id,
      status: round.status,
      scheduledAt: round.scheduledAt,
      selectedTicketNumber: settled ? round.selectedTicketNumber : null,
      selectedAddress: winner?.address ?? null,
      rewardAmount: settled ? round.rewardAmount : null,
    };
  }

  getHistory(page: number, pageSize: number) {
    return this.getRounds(page, pageSize, {}, true);
  }

  async getRounds(page: number, pageSize: number, filters: { roundNo?: string; address?: string }, settledOnly = false) {
    const owner = filters?.address ? await this.dataSource.getRepository(Account)
      .findOne({ where: { address: filters.address }, select: { id: true } }) : null;
    if (filters?.address && !owner) return { list: [], total: 0, page, pageSize };
    const [list, total] = await this.dataSource
      .getRepository(DonationRound)
      .findAndCount({
        where: { ...(settledOnly && { status: DonationRoundStatus.Settled }), ...(filters.roundNo && { roundNo: filters.roundNo }), ...(owner && { selectedAccountId: owner.id }) },
        order: settledOnly ? { settledAt: 'DESC', id: 'DESC' } : { id: 'DESC' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
    const accountIds = list
      .map((round) => round.selectedAccountId)
      .filter((id): id is number => id != null);
    const accounts =
      accountIds.length > 0
        ? await this.dataSource.getRepository(Account).findBy({
            id: In(accountIds),
          })
        : [];
    const addressMap = new Map(
      accounts.map((account) => [account.id, account.address]),
    );
    return {
      list: list.map((round) => ({
        ...this.serializeRound(round),
        selectedAddress: round.selectedAccountId
          ? (addressMap.get(round.selectedAccountId) ?? null)
          : null,
      })),
      total,
      page,
      pageSize,
    };
  }

  async purchaseMarketMakerQualification(accountId: number) {
    const config = await this.configService.getDonationConfig();
    if (!config.enabled) throw new ForbiddenException('DONATION_DISABLED');
    return this.dataSource.transaction(async (manager) => {
      const account = await manager.getRepository(Account).findOne({
        where: { id: accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      if (account.isMarketMaker)
        throw new ConflictException('MARKET_MAKER_ALREADY_QUALIFIED');
      const eligibility =
        await this.configService.getMarketMakerEligibilityConfig();
      const alreadyEligible =
        account.nodeLevel === eligibility.nodeLevel ||
        Math.max(account.vipLevel, account.manualVipLevel) >=
          eligibility.vipLevel ||
        (await manager
          .getRepository(MarketMakerWhitelist)
          .exists({ where: { accountId } }));
      if (alreadyEligible)
        throw new ConflictException('MARKET_MAKER_ALREADY_QUALIFIED');
      const repository = manager.getRepository(
        MarketMakerContributionQualification,
      );
      if (await repository.exists({ where: { accountId } }))
        throw new ConflictException('MARKET_MAKER_ALREADY_QUALIFIED');
      const price = config.marketMakerContributionPrice;
      if (BigInt(account.contributionBalance) < price)
        throw new ConflictException('INSUFFICIENT_CONTRIBUTION');
      const before = account.contributionBalance;
      account.contributionBalance = (
        BigInt(account.contributionBalance) - price
      ).toString();
      await manager.save(account);
      const qualification = await repository.save({
        accountId,
        contributionPrice: price.toString(),
        createdAt: Math.floor(Date.now() / 1000),
      });
      await manager.getRepository(ContributionLog).save({
        accountId,
        type: ContributionLogType.MarketMakerQualificationPurchase,
        amount: (-price).toString(),
        balanceBefore: before,
        balanceAfter: account.contributionBalance,
        referenceType: 'market_maker_qualification',
        referenceId: qualification.id,
        createdAt: qualification.createdAt,
      });
      return {
        qualification,
        contributionBalance: account.contributionBalance,
      };
    });
  }

  async settleDueRound() {
    const config = await this.configService.getDonationConfig();
    const result = await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        'donation_settlement',
      ]);
      const round = await this.getOrCreateOpenRound(manager, config);
      const now = Math.floor(Date.now() / 1000);
      if (now < round.scheduledAt)
        return { status: 'not_due', round: this.serializeRound(round) };
      if (
        round.ticketCount < round.minTicketCount ||
        round.participantCount < round.minParticipantCount
      ) {
        round.status = DonationRoundStatus.WaitingMinimum;
        while (round.scheduledAt <= now)
          round.scheduledAt += round.intervalSeconds;
        round.updatedAt = now;
        await manager.save(round);
        return { status: 'waiting_minimum', round: this.serializeRound(round) };
      }
      const random = Math.random();
      const selectedIndex = Math.floor(random * round.ticketCount);
      const [selected] = await manager.getRepository(DonationTicket).find({
        where: { roundId: round.id },
        order: { id: 'ASC' },
        skip: selectedIndex,
        take: 1,
      });
      if (!selected) throw new NotFoundException('DONATION_TICKET_NOT_FOUND');
      const state = await manager.getRepository(DonationState).findOne({
        where: { id: 1 },
        lock: { mode: 'pessimistic_write' },
      });
      if (!state) throw new NotFoundException('DONATION_STATE_NOT_FOUND');
      const winner = await manager.getRepository(Account).findOne({
        where: { id: selected.accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!winner) throw new NotFoundException('ACCOUNT_NOT_FOUND');
      const total = BigInt(round.totalSpaceAmount);
      const reward = calculateRewardPool(total, round.rewardBp);
      const burn = total - reward;
      const balanceBefore = winner.balance;
      const pendingBefore = state.pendingBurnSpace;
      winner.balance = (BigInt(winner.balance) + reward).toString();
      winner.isFrozen = true;
      state.pendingBurnSpace = (
        BigInt(state.pendingBurnSpace) + burn
      ).toString();
      state.updatedAt = now;
      round.status = DonationRoundStatus.Settled;
      round.settledAt = now;
      round.selectedTicketId = selected.id;
      round.selectedTicketNumber = selected.ticketNumber;
      round.selectedAccountId = selected.accountId;
      round.rewardAmount = reward.toString();
      round.burnAmount = burn.toString();
      round.randomValue = random.toString();
      round.selectedIndex = selectedIndex;
      round.updatedAt = now;
      await manager.save([winner, state, round]);
      await manager.getRepository(AccountBalanceLog).save({
        accountId: winner.id,
        type: AccountBalanceLogType.DonationReward,
        token: AccountBalanceLogToken.Space,
        amount: reward.toString(),
        balanceBefore,
        balanceAfter: winner.balance,
        createdAt: now,
      });
      await manager.getRepository(DonationBurnLog).save({
        roundId: round.id,
        type: DonationBurnLogType.RoundAllocation,
        amount: burn.toString(),
        pendingBefore,
        pendingAfter: state.pendingBurnSpace,
        createdAt: now,
      });
      await this.createRound(manager, config, round.scheduledAt, now);
      return { status: 'settled', round: this.serializeRound(round), winnerAccountId: winner.id };
    });
    if (result.status === 'settled') {
      this.logger.log(
        `捐献回馈已入账并冻结账号 round=${result.round.roundNo} accountId=${result.winnerAccountId} ticket=${result.round.selectedTicketNumber}`,
      );
    }
    return result;
  }

  async getRoundAudit(id: number) {
    const [audit] = await this.dataSource.query(`
      SELECT r.round_no AS "roundNo", r.status, r.total_space_amount::text AS "totalSpaceAmount",
             r.reward_amount::text AS "rewardAmount", r.burn_amount::text AS "burnAmount",
             r.start_at AS "startAt", r.scheduled_at AS "scheduledAt", r.settled_at AS "settledAt",
             r.ticket_count AS "ticketCount", r.participant_count AS "participantCount",
             r.min_ticket_count AS "minTicketCount", r.min_participant_count AS "minParticipantCount",
             r.interval_seconds AS "intervalSeconds", r.reward_bp AS "rewardBp", r.ticket_price::text AS "ticketPrice",
             a.address, r.selected_ticket_number AS "ticketNumber",
             r.random_value AS "randomValue", r.selected_index + 1 AS position,
             s.tickets, s.people, s.held,
             round(100.0 * s.held / nullif(s.tickets, 0), 4)::text AS "sharePct",
             s.tickets = r.ticket_count AND s.people = r.participant_count AS "countsMatch",
             coalesce(p.id = r.selected_ticket_id AND p.account_id = r.selected_account_id
               AND p.ticket_number = r.selected_ticket_number, false) AS "ticketMatches",
             floor(r.random_value::double precision * r.ticket_count) = r.selected_index AS "indexMatches"
      FROM donation_round r LEFT JOIN account a ON a.id = r.selected_account_id
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS tickets, count(distinct t.account_id)::int AS people,
               (count(*) FILTER (WHERE t.account_id = r.selected_account_id))::int AS held
        FROM donation_ticket t WHERE t.round_id = r.id
      ) s
      LEFT JOIN LATERAL (
        SELECT t.id, t.account_id, t.ticket_number FROM donation_ticket t WHERE t.round_id = r.id
        ORDER BY t.id OFFSET r.selected_index LIMIT 1
      ) p ON r.status = 'settled' WHERE r.id = $1
    `, [id]);
    if (!audit) throw new NotFoundException('DONATION_ROUND_NOT_FOUND');
    return {
      ...audit,
      rewardPoolAmount: audit.status === DonationRoundStatus.Settled
        ? audit.rewardAmount
        : calculateRewardPool(BigInt(audit.totalSpaceAmount), audit.rewardBp).toString(),
    };
  }

  async getRoundParticipants(id: number, page: number, pageSize: number) {
    return this.dataSource.transaction('REPEATABLE READ', async manager => {
      const round = await manager.getRepository(DonationRound).findOneBy({ id });
      if (!round) throw new NotFoundException('DONATION_ROUND_NOT_FOUND');
      const [summary] = await manager.query(
        'SELECT count(DISTINCT account_id)::int AS total FROM donation_ticket WHERE round_id = $1', [id],
      );
      const list = await manager.query(`
        SELECT t.account_id AS "accountId", a.address, count(*)::int AS "ticketCount",
               sum(t.price)::text AS "donated", bool_or(t.id = $2::integer) IS TRUE AS "isWinner"
        FROM donation_ticket t JOIN account a ON a.id = t.account_id
        WHERE t.round_id = $1 GROUP BY t.account_id, a.address
        ORDER BY count(*) DESC, t.account_id ASC LIMIT $3 OFFSET $4
      `, [id, round.selectedTicketId, pageSize, (page - 1) * pageSize]);
      return { list, total: summary.total, page, pageSize };
    });
  }

  async getAdminOverview() {
    const config = await this.configService.getDonationConfig();
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const round = await manager.getRepository(DonationRound).findOne({
        where: { status: In([DonationRoundStatus.Open, DonationRoundStatus.WaitingMinimum]) },
        order: { id: 'DESC' },
      });
      const [totals] = await manager.query(`
        SELECT coalesce(sum(total_space_amount), 0)::text AS donated,
               coalesce(sum(reward_amount) FILTER (WHERE status = 'settled'), 0)::text AS paid
        FROM donation_round
      `);
      const state = await manager
        .getRepository(DonationState)
        .findOneBy({ id: 1 });
      return {
        round: round ? { ...this.serializeRound(round), intervalSeconds: round.intervalSeconds, rewardBp: round.rewardBp } : null,
        totals, state,
        config: {
          ...config,
          ticketPrice: config.ticketPrice.toString(),
          contributionPerSpace: config.contributionPerSpace.toString(),
          marketMakerContributionPrice:
            config.marketMakerContributionPrice.toString(),
        },
      };
    });
  }

  private async getOrCreateOpenRound(
    manager: EntityManager,
    config: Awaited<ReturnType<ConfigService['getDonationConfig']>>,
  ) {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      'donation_round_create',
    ]);
    const repository = manager.getRepository(DonationRound);
    let round = await repository.findOne({
      where: {
        status: In([
          DonationRoundStatus.Open,
          DonationRoundStatus.WaitingMinimum,
        ]),
      },
      order: { id: 'DESC' },
      lock: { mode: 'pessimistic_write' },
    });
    if (round) return round;
    const now = Math.floor(Date.now() / 1000);
    round = await this.createRound(manager, config, now, now);
    return round;
  }

  private async createRound(
    manager: EntityManager,
    config: Awaited<ReturnType<ConfigService['getDonationConfig']>>,
    startAt: number,
    now: number,
  ) {
    const scheduledAt = nextDonationSettlementAt(startAt, config.intervalSeconds);
    return manager.getRepository(DonationRound).save({
      roundNo: `D${startAt}`,
      status: DonationRoundStatus.Open,
      startAt,
      scheduledAt,
      settledAt: null,
      ticketPrice: config.ticketPrice.toString(),
      minTicketCount: config.minTicketCount,
      minParticipantCount: config.minParticipantCount,
      intervalSeconds: config.intervalSeconds,
      rewardBp: config.rewardBp,
      ticketCount: 0,
      participantCount: 0,
      totalSpaceAmount: '0',
      selectedTicketId: null,
      selectedTicketNumber: null,
      selectedAccountId: null,
      rewardAmount: '0',
      burnAmount: '0',
      randomValue: null,
      selectedIndex: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  private createTicketNumber() {
    return Array.from({ length: 8 }, () =>
      this.ticketCharacters.charAt(
        Math.floor(Math.random() * this.ticketCharacters.length),
      ),
    ).join('');
  }

  private serializeRound(round: DonationRound) {
    return {
      id: round.id,
      roundNo: round.roundNo,
      status: round.status,
      startAt: round.startAt,
      scheduledAt: round.scheduledAt,
      settledAt: round.settledAt,
      ticketPrice: round.ticketPrice,
      minTicketCount: round.minTicketCount,
      minParticipantCount: round.minParticipantCount,
      ticketCount: round.ticketCount,
      participantCount: round.participantCount,
      totalSpaceAmount: round.totalSpaceAmount,
      rewardPoolAmount:
        round.status === DonationRoundStatus.Settled
          ? round.rewardAmount
          : calculateRewardPool(
              BigInt(round.totalSpaceAmount),
              round.rewardBp,
            ).toString(),
      selectedTicketNumber: round.selectedTicketNumber,
      rewardAmount: round.rewardAmount,
      burnAmount: round.burnAmount,
    };
  }
}

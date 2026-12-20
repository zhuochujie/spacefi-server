import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import {
  CurrentAccount,
  type JwtAccount,
} from 'src/common/decorators/current-account.decorator';
import { DonationService } from './donation.service';
import { AllowWhenFrozen } from '../auth/account-freeze.guard';
import { PurchaseDonationTicketsDto } from './dto/purchase-donation-tickets.dto';
import {
  DonationPageQueryDto,
  DonationTicketPageQueryDto,
} from './dto/donation-page-query.dto';

@Controller('donation')
export class DonationController {
  constructor(private readonly service: DonationService) {}

  @Get('overview')
  overview(@CurrentAccount() account: JwtAccount) {
    return this.service.getOverview(account.sub);
  }

  @Post('tickets')
  @AllowWhenFrozen()
  purchase(
    @CurrentAccount() account: JwtAccount,
    @Body() dto: PurchaseDonationTicketsDto,
  ) {
    return this.service.purchaseTickets(account.sub, dto.quantity);
  }

  @Get('my-tickets')
  myTickets(
    @CurrentAccount() account: JwtAccount,
    @Query() query: DonationTicketPageQueryDto,
  ) {
    return this.service.getMyTickets(account.sub, query);
  }

  @Get('history')
  history(@Query() query: DonationPageQueryDto) {
    return this.service.getHistory(query.page, query.pageSize);
  }

  @Get('rounds/:id/result')
  roundResult(@Param('id', ParseIntPipe) id: number) {
    return this.service.getRoundResult(id);
  }

  @Get('contribution-logs')
  contributionLogs(@CurrentAccount() account: JwtAccount, @Query() query: DonationPageQueryDto) {
    return this.service.getContributionLogs(account.sub, query.page, query.pageSize);
  }

  @Post('market-maker-qualification')
  qualification(@CurrentAccount() account: JwtAccount) {
    return this.service.purchaseMarketMakerQualification(account.sub);
  }
}

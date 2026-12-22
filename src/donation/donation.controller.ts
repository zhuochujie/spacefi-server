import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  CurrentAccount,
  type JwtAccount,
} from 'src/common/decorators/current-account.decorator';
import { DonationService } from './donation.service';
import { AllowWhenFrozen } from '../auth/account-freeze.guard';
import { MaintenanceBlocked } from 'src/maintenance/maintenance-blocked.decorator';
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
  @MaintenanceBlocked()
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
}

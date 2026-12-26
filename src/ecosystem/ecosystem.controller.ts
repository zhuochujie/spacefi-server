import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  CurrentAccount,
  type JwtAccount,
} from 'src/common/decorators/current-account.decorator';
import { MaintenanceBlocked } from 'src/maintenance/maintenance-blocked.decorator';
import { EcosystemService } from './ecosystem.service';
import { ContributionService } from './contribution.service';
import { ContributionPageQueryDto } from './dto/contribution-page-query.dto';
import { TransferContributionDto } from './dto/transfer-contribution.dto';
import { BurnPoolTransferDto } from './dto/burn-pool-transfer.dto';

@Controller('ecosystem')
export class EcosystemController {
  constructor(
    private readonly ecosystem: EcosystemService,
    private readonly contribution: ContributionService,
  ) {}

  @Get('overview')
  overview(@CurrentAccount() account: JwtAccount) {
    return this.ecosystem.getOverview(account.sub);
  }

  @Get('contribution-logs')
  contributionLogs(
    @CurrentAccount() account: JwtAccount,
    @Query() query: ContributionPageQueryDto,
  ) {
    return this.contribution.getContributionLogs(
      account.sub,
      query.page,
      query.pageSize,
    );
  }

  @Post('contribution-transfer')
  @MaintenanceBlocked()
  transferContribution(
    @CurrentAccount() account: JwtAccount,
    @Body() dto: TransferContributionDto,
  ) {
    return this.contribution.transferContribution(
      account.sub,
      dto.toAddress,
      dto.amount,
    );
  }

  @Post('market-maker-qualification')
  qualification(@CurrentAccount() account: JwtAccount) {
    return this.ecosystem.purchaseMarketMakerQualification(account.sub);
  }

  @Get('burn-pool')
  burnPool(@CurrentAccount() account: JwtAccount) {
    return this.ecosystem.getBurnPool(account.sub);
  }

  @Get('burn-pool/logs')
  burnPoolLogs(
    @CurrentAccount() account: JwtAccount,
    @Query() query: ContributionPageQueryDto,
  ) {
    return this.contribution.getBurnPoolLogs(account.sub, query.page, query.pageSize);
  }

  @Post('burn-pool/transfer')
  @MaintenanceBlocked()
  transferToBurnPool(
    @CurrentAccount() account: JwtAccount,
    @Body() dto: BurnPoolTransferDto,
  ) {
    return this.contribution.transferToBurnPool(account.sub, dto.amount);
  }
}

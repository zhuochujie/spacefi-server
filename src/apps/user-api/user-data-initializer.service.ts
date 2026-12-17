import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { AccountService } from 'src/account/account.service';
import { ConfigService } from 'src/config/config.service';
import { MinerService } from 'src/miner/miner.service';
import { BuybackService } from 'src/buyback/buyback.service';
import { DonationService } from 'src/donation/donation.service';

@Injectable()
export class UserDataInitializerService implements OnApplicationBootstrap {
  constructor(
    private readonly configService: ConfigService,
    private readonly accountService: AccountService,
    private readonly minerService: MinerService,
    private readonly buybackService: BuybackService,
    private readonly donationService: DonationService,
  ) {}

  async onApplicationBootstrap() {
    await this.configService.initializeDefaults();
    await this.accountService.initializeDefaults();
    await this.minerService.initializeDefaults();
    await this.buybackService.initializeDefaults();
    await this.donationService.initializeDefaults();
  }
}

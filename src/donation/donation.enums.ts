export enum DonationRoundStatus {
  Open = 'open',
  WaitingMinimum = 'waiting_minimum',
  Settled = 'settled',
}

export enum ContributionLogType {
  DonationTicketPurchase = 'donation_ticket_purchase',
  MarketMakerQualificationPurchase = 'market_maker_qualification_purchase',
  AdminAdjustment = 'admin_adjustment',
}

export enum DonationBurnLogType {
  RoundAllocation = 'round_allocation',
  ManualTransfer = 'manual_transfer',
}

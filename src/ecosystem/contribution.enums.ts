export enum ContributionLogType {
  // Keep the existing donation type for historic ledgers and test resets.
  DonationTicketPurchase = 'donation_ticket_purchase',
  GameReward = 'game_reward',
  MarketMakerQualificationPurchase = 'market_maker_qualification_purchase',
  AdminAdjustment = 'admin_adjustment',
  DonationContributionReversal = 'donation_contribution_reversal',
  QualificationRefund = 'qualification_refund',
  TransferOut = 'contribution_transfer_out',
  TransferIn = 'contribution_transfer_in',
  BurnPoolTransferOut = 'contribution_burn_pool_transfer',
}

export enum BuybackToken {
  Space = 'SPACE',
  Usdt = 'USDT',
}

export enum BuybackSignatureKind {
  Deposit = 'deposit',
  Withdraw = 'withdraw',
}

export enum BuybackSignatureStatus {
  Pending = 'pending',
  Used = 'used',
  Unused = 'unused',
}

export enum BuybackTradeType {
  UserSell = 'user_sell',
  MakerBuy = 'maker_buy',
}

export enum BuybackBalanceLogType {
  Deposit = 'deposit',
  Trade = 'trade',
  Withdraw = 'withdraw',
  WithdrawRefund = 'withdraw_refund',
  FeeIncome = 'fee_income',
  BurnTransferIn = 'burn_transfer_in',
  FeeTransferIn = 'fee_transfer_in',
}

export enum BuybackPoolTransferType {
  BurnSpace = 'burn_space',
  FeeUsdt = 'fee_usdt',
}

export enum BuybackPoolBalanceLogType {
  AdminTransferIn = 'admin_transfer_in',
  AdminTransferOut = 'admin_transfer_out',
}

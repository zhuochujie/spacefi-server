CREATE INDEX IF NOT EXISTS idx_buyback_trade_maker_created
  ON buyback_trade(created_at DESC, id DESC)
  WHERE type = 'maker_buy';

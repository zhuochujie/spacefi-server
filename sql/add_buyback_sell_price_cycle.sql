BEGIN;

ALTER TABLE buyback_pool_state
  ADD COLUMN IF NOT EXISTS sell_price_cycle_start_at INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sell_price_cycle_space NUMERIC(28,0) NOT NULL DEFAULT 0;

UPDATE buyback_pool_state
SET
  sell_price_cycle_start_at = EXTRACT(
    EPOCH FROM (
      date_trunc('day', now() AT TIME ZONE 'Asia/Shanghai')
      AT TIME ZONE 'Asia/Shanghai'
    )
  )::integer,
  sell_price_cycle_space = daily_sell_space
WHERE sell_price_cycle_start_at <= 0;

INSERT INTO config (key, value, "desc", is_admin_editable)
VALUES (
  'BUYBACK_SELL_PRICE_RESET_DAYS',
  '10',
  '用户卖出价格与销毁档位累计周期天数，默认10天；周期到期后恢复默认价格',
  true
)
ON CONFLICT (key) DO NOTHING;

COMMIT;

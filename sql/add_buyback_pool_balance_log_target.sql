CREATE TABLE IF NOT EXISTS buyback_pool_balance_log (
  id SERIAL PRIMARY KEY,
  source_account_id INTEGER REFERENCES account(id) ON DELETE SET NULL,
  target_account_id INTEGER REFERENCES account(id) ON DELETE SET NULL,
  type VARCHAR(32) NOT NULL,
  token buyback_token_enum NOT NULL,
  amount NUMERIC(28,0) NOT NULL,
  balance_before NUMERIC(28,0) NOT NULL,
  balance_after NUMERIC(28,0) NOT NULL,
  created_at INTEGER NOT NULL
);

ALTER TABLE buyback_pool_balance_log
  ADD COLUMN IF NOT EXISTS target_account_id INTEGER
  REFERENCES account(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_buyback_pool_balance_log_target_created
  ON buyback_pool_balance_log(target_account_id, created_at);

CREATE INDEX IF NOT EXISTS idx_buyback_pool_balance_log_created
  ON buyback_pool_balance_log(created_at);

CREATE INDEX IF NOT EXISTS idx_buyback_pool_balance_log_source_created
  ON buyback_pool_balance_log(source_account_id, created_at);

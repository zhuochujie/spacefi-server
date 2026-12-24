BEGIN;

ALTER TABLE account
  ADD COLUMN IF NOT EXISTS contribution_burn_balance NUMERIC(28,0) NOT NULL DEFAULT 0;

-- Keep burn audit records even if an account is later deleted.
CREATE TABLE IF NOT EXISTS contribution_burn_log (
  id SERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL,
  type VARCHAR(32) NOT NULL,
  amount NUMERIC(28,0) NOT NULL,
  balance_before NUMERIC(28,0) NOT NULL,
  balance_after NUMERIC(28,0) NOT NULL,
  accelerated_space NUMERIC(28,0) NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  CHECK (balance_before >= 0 AND balance_after >= 0 AND balance_after = balance_before + amount),
  CHECK ((type = 'transfer_in' AND amount > 0 AND accelerated_space = 0)
      OR (type = 'burn' AND amount < 0 AND accelerated_space > 0))
);
CREATE INDEX IF NOT EXISTS idx_contribution_burn_log_account_created ON contribution_burn_log(account_id, created_at);

-- Global pending on-chain destruction amount. No on-chain processing yet.
CREATE TABLE IF NOT EXISTS contribution_burn_state (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pending_burn_contribution NUMERIC(38,0) NOT NULL DEFAULT 0 CHECK (pending_burn_contribution >= 0),
  updated_at INTEGER NOT NULL DEFAULT 0
);
-- If a preliminary burn ledger already exists, initialize from its actual consumption.
-- Re-running this migration must never restore already-processed pending balance.
INSERT INTO contribution_burn_state (id, pending_burn_contribution, updated_at)
SELECT 1, COALESCE(SUM(-amount), 0), floor(extract(epoch FROM now()))::integer
FROM contribution_burn_log WHERE type = 'burn'
ON CONFLICT (id) DO NOTHING;

INSERT INTO config (key, value, "desc", is_admin_editable)
VALUES ('CONTRIBUTION_ACCELERATION_RATIO', '4000000000000000000', '每消耗1贡献值可加速的SPACE，18位精度，默认4；', true)
ON CONFLICT (key) DO NOTHING;

COMMIT;

ALTER TYPE account_balance_log_type_enum ADD VALUE IF NOT EXISTS 'donation';
ALTER TYPE account_balance_log_type_enum ADD VALUE IF NOT EXISTS 'donation_reward';

BEGIN;

ALTER TABLE account
  ADD COLUMN IF NOT EXISTS contribution_balance NUMERIC(28,0) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS donation_state (
  id INTEGER PRIMARY KEY DEFAULT 1,
  pending_burn_space NUMERIC(28,0) NOT NULL DEFAULT 0,
  total_processed_burn_space NUMERIC(28,0) NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
INSERT INTO donation_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS donation_round (
  id SERIAL PRIMARY KEY,
  round_no VARCHAR NOT NULL UNIQUE,
  status VARCHAR(32) NOT NULL,
  start_at INTEGER NOT NULL,
  scheduled_at INTEGER NOT NULL,
  settled_at INTEGER,
  ticket_price NUMERIC(28,0) NOT NULL,
  min_ticket_count INTEGER NOT NULL,
  min_participant_count INTEGER NOT NULL,
  interval_seconds INTEGER NOT NULL,
  reward_bp INTEGER NOT NULL,
  ticket_count INTEGER NOT NULL DEFAULT 0,
  participant_count INTEGER NOT NULL DEFAULT 0,
  total_space_amount NUMERIC(28,0) NOT NULL DEFAULT 0,
  selected_ticket_id INTEGER,
  selected_ticket_number VARCHAR(8),
  selected_account_id INTEGER REFERENCES account(id) ON DELETE SET NULL,
  reward_amount NUMERIC(28,0) NOT NULL DEFAULT 0,
  burn_amount NUMERIC(28,0) NOT NULL DEFAULT 0,
  random_value VARCHAR(32),
  selected_index INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_donation_round_status_scheduled ON donation_round(status, scheduled_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_donation_round_one_active
  ON donation_round((1)) WHERE status IN ('open', 'waiting_minimum');

CREATE TABLE IF NOT EXISTS donation_ticket (
  id SERIAL PRIMARY KEY,
  round_id INTEGER NOT NULL REFERENCES donation_round(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  ticket_number VARCHAR(8) NOT NULL,
  price NUMERIC(28,0) NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(round_id, ticket_number)
);
CREATE INDEX IF NOT EXISTS idx_donation_ticket_round_id ON donation_ticket(round_id, id);
CREATE INDEX IF NOT EXISTS idx_donation_ticket_account_created ON donation_ticket(account_id, created_at);

CREATE TABLE IF NOT EXISTS contribution_log (
  id SERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  type VARCHAR(48) NOT NULL,
  amount NUMERIC(28,0) NOT NULL,
  balance_before NUMERIC(28,0) NOT NULL,
  balance_after NUMERIC(28,0) NOT NULL,
  reference_type VARCHAR(32),
  reference_id INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contribution_log_account_created ON contribution_log(account_id, created_at);

CREATE TABLE IF NOT EXISTS market_maker_contribution_qualification (
  id SERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL UNIQUE REFERENCES account(id) ON DELETE CASCADE,
  contribution_price NUMERIC(28,0) NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS donation_burn_log (
  id SERIAL PRIMARY KEY,
  round_id INTEGER REFERENCES donation_round(id) ON DELETE SET NULL,
  type VARCHAR(32) NOT NULL,
  amount NUMERIC(28,0) NOT NULL,
  pending_before NUMERIC(28,0) NOT NULL,
  pending_after NUMERIC(28,0) NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_donation_burn_log_created ON donation_burn_log(created_at);

INSERT INTO config (key, value, "desc", is_admin_editable) VALUES
  ('DONATION_ENABLED', '0', 'SPACE捐赠生态开关，1开启，0关闭', true),
  ('DONATION_TICKET_PRICE_WEI', '10000000000000000000', '每份捐赠凭证价格，SPACE wei，默认10 SPACE', true),
  ('DONATION_MIN_TICKET_COUNT', '5', '回馈结算最低凭证数量，默认5', true),
  ('DONATION_MIN_PARTICIPANT_COUNT', '2', '回馈结算最低参与人数，默认2', true),
  ('DONATION_INTERVAL_SECONDS', '28800', '捐赠回馈检查周期秒数，默认8小时，北京时间04:00、12:00、20:00', true),
  ('DONATION_REWARD_BP', '5000', '捐赠总额用于回馈的比例，默认50%', true),
  ('DONATION_CONTRIBUTION_PER_SPACE_WEI', '500000000000000000', '每捐赠1 SPACE获得的贡献值，贡献值wei，默认0.5', true),
  ('DONATION_MARKET_MAKER_CONTRIBUTION_PRICE_WEI', '20000000000000000000000', '兑换永久做市商申请资格所需贡献值，默认20000', true)
ON CONFLICT (key) DO NOTHING;

COMMIT;

-- Run and commit before running reset_test_donations.sql.
ALTER TYPE account_balance_log_type_enum ADD VALUE IF NOT EXISTS 'donation_refund';
ALTER TYPE account_balance_log_type_enum ADD VALUE IF NOT EXISTS 'donation_reward_reversal';

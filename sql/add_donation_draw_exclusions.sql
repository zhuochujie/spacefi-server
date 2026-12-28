ALTER TABLE donation_round
    ADD COLUMN IF NOT EXISTS draw_excluded_account_ids integer[],
    ADD COLUMN IF NOT EXISTS winner_address varchar(42);

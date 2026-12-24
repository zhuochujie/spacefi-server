-- Integration fixture. Run only in a newly created isolated test database.
\set ON_ERROR_STOP on
DO $$
BEGIN
    IF current_database() <> 'contribution_burn_pool_test' OR to_regclass('account') IS NOT NULL THEN
        RAISE EXCEPTION 'This fixture requires an empty contribution_burn_pool_test database';
    END IF;
END $$;

CREATE TABLE config (key text PRIMARY KEY, value text NOT NULL, "desc" text, is_admin_editable boolean);
CREATE TABLE account (
    id integer PRIMARY KEY,
    balance numeric(28,0) NOT NULL DEFAULT 0,
    contribution_balance numeric(28,0) NOT NULL DEFAULT 0
);
CREATE TABLE account_miner (
    id integer PRIMARY KEY,
    account_id integer NOT NULL REFERENCES account(id),
    cycle integer NOT NULL DEFAULT 1,
    reward_per_second numeric(28,0) NOT NULL,
    expected_reward numeric(28,0) NOT NULL,
    produced_reward numeric(28,0) NOT NULL DEFAULT 0,
    last_reward_at integer NOT NULL
);
CREATE TABLE account_relation (superior_id integer, subordinate_id integer, level integer);
CREATE TABLE account_balance_log (
    id serial PRIMARY KEY, account_id integer, type text, token text, amount numeric(28,0),
    balance_before numeric(28,0), balance_after numeric(28,0), created_at integer
);
-- This test isolates the distribution procedure; commission eligibility is fixed.
CREATE FUNCTION compute_commission_level(integer) RETURNS integer LANGUAGE sql AS $$ SELECT 10 $$;
INSERT INTO config (key, value) VALUES ('TEAM_REWARD_BP', '1000');

\ir ../sql/add_contribution_burn_pool.sql
\ir ../sql/distribute_miner_rewards.sql

BEGIN;
INSERT INTO account (id, contribution_burn_balance) VALUES
    (1, 50e18), (2, 10e18), (3, 0), (4, 50e18), (5, 50e18), (10, 0);
INSERT INTO account_relation VALUES (1,10,1),(2,10,2),(3,10,3),(4,10,4),(5,10,5);
INSERT INTO account_miner (id, account_id, cycle, reward_per_second, expected_reward, last_reward_at)
VALUES
    (11,1,1,0,30e18,extract(epoch FROM now())::int),
    (12,1,2,0,100e18,extract(epoch FROM now())::int),
    (21,2,1,0,1000e18,extract(epoch FROM now())::int),
    (31,3,1,0,1000e18,extract(epoch FROM now())::int),
    (41,4,1,0,30e18,extract(epoch FROM now())::int),
    (101,10,1,10e18,1000e18,extract(epoch FROM now())::int - 100);
CALL distribute_miner_rewards();

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM (VALUES
            (1,100e18,25e18),
            (2,40e18,0),
            (3,0,0),
            (4,30e18,42.5e18),
            (5,0,50e18),
            (10,1000e18,0)
        ) e(id, balance, pool)
        JOIN account a ON a.id = e.id
        WHERE a.balance <> e.balance OR a.contribution_burn_balance <> e.pool
    ) THEN RAISE EXCEPTION 'Default ratio/caps failed'; END IF;
    IF NOT EXISTS (SELECT 1 FROM account_miner WHERE id=11 AND produced_reward=30e18)
       OR NOT EXISTS (SELECT 1 FROM account_miner WHERE id=12 AND produced_reward=70e18) THEN
        RAISE EXCEPTION 'Miner allocation order failed';
    END IF;
    IF (SELECT count(*) FROM contribution_burn_log WHERE type='burn') <> 3
       OR (SELECT sum(-amount) FROM contribution_burn_log) <> 42.5e18
       OR (SELECT pending_burn_contribution FROM contribution_burn_state WHERE id=1) <> 42.5e18
       OR (SELECT sum(accelerated_space) FROM contribution_burn_log) <> 170e18
       OR (SELECT sum(amount) FROM account_balance_log WHERE type='team_reward') <> 170e18 THEN
        RAISE EXCEPTION 'Burn or SPACE ledger mismatch';
    END IF;
END $$;
COMMIT;

-- Fractional ratio and smallest-base-unit rounding.
BEGIN;
UPDATE config SET value='2500000000000000000' WHERE key='CONTRIBUTION_ACCELERATION_RATIO';
INSERT INTO account (id, contribution_burn_balance) VALUES (20,10e18), (21,10), (30,0), (31,0);
INSERT INTO account_relation VALUES (20,30,1),(21,31,1);
INSERT INTO account_miner (id, account_id, reward_per_second, expected_reward, last_reward_at)
VALUES
    (201,20,0,1000e18,extract(epoch FROM now())::int),
    (211,21,0,100,extract(epoch FROM now())::int),
    (301,30,10e18,1000e18,extract(epoch FROM now())::int - 100),
    (311,31,30,30,extract(epoch FROM now())::int - 1);
CALL distribute_miner_rewards();
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM account WHERE id=20 AND balance=25e18 AND contribution_burn_balance=0)
       OR NOT EXISTS (SELECT 1 FROM account WHERE id=21 AND balance=2 AND contribution_burn_balance=9) THEN
       RAISE EXCEPTION 'Fractional ratio or base-unit rounding failed';
    END IF;
    IF (SELECT count(*) FROM contribution_burn_log WHERE type='burn') <> 5
       OR (SELECT pending_burn_contribution FROM contribution_burn_state WHERE id=1) <> 52.5e18 + 1 THEN
        RAISE EXCEPTION 'Unexpected burn count';
    END IF;
END $$;
COMMIT;

-- Team reward cap is zero: own mining still pays, no contribution is consumed.
BEGIN;
UPDATE config SET value='0' WHERE key='TEAM_REWARD_BP';
INSERT INTO account (id, contribution_burn_balance) VALUES (40,100e18),(41,0);
INSERT INTO account_relation VALUES (40,41,1);
INSERT INTO account_miner (id, account_id, reward_per_second, expected_reward, last_reward_at)
VALUES (401,40,0,1000e18,extract(epoch FROM now())::int),
       (411,41,10e18,1000e18,extract(epoch FROM now())::int - 100);
CALL distribute_miner_rewards();
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM account WHERE id=40 AND balance=0 AND contribution_burn_balance=100e18)
       OR NOT EXISTS (SELECT 1 FROM account WHERE id=41 AND balance=1000e18)
       OR (SELECT pending_burn_contribution FROM contribution_burn_state WHERE id=1) <> 52.5e18 + 1
       OR (SELECT count(*) FROM contribution_burn_log WHERE type='burn') <> 5 THEN
       RAISE EXCEPTION 'Zero team cap failed';
    END IF;
END $$;
COMMIT;

-- Future processing will decrement global pending. Re-running the migration must preserve it.
UPDATE contribution_burn_state SET pending_burn_contribution = pending_burn_contribution - 10e18 WHERE id=1;
\ir ../sql/add_contribution_burn_pool.sql
DO $$
BEGIN
    IF (SELECT pending_burn_contribution FROM contribution_burn_state WHERE id=1) <> 42.5e18 + 1 THEN
        RAISE EXCEPTION 'Migration reset the global pending balance';
    END IF;
END $$;

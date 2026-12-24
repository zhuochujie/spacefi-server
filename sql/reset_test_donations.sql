-- ONE-TIME reset of ALL donation activity before official launch.
-- Prerequisites:
-- 1. Back up the business database. Set DONATION_ENABLED=0; finish all requests,
--    stop user-api, admin-api and worker (and any other database writers).
-- 2. Unfinished rounds may contain tickets, but must not have issued rewards
--    or recorded burn allocations. Confirm no contribution-based maker
--    qualifications have been used on-chain (including outstanding signatures).
-- 3. Run add_donation_reversal_log_types.sql separately and let it COMMIT.
-- 4. Run this file with psql -X -v ON_ERROR_STOP=1 -f ... (not --single-transaction).
-- Do not delete the donation_test_archive schema: it is the one-time guard.

BEGIN;
SET LOCAL lock_timeout = '10s';

SELECT pg_advisory_xact_lock(hashtext('donation_settlement'));
SELECT pg_advisory_xact_lock(hashtext('donation_round_create'));
LOCK TABLE config, account, account_balance_log, donation_round,
    donation_ticket, contribution_log, market_maker_contribution_qualification,
    donation_burn_log, donation_state IN EXCLUSIVE MODE;

DO $$
BEGIN
    IF to_regnamespace('donation_test_archive') IS NOT NULL THEN
        RAISE EXCEPTION 'Test donation reset already executed (archive exists)';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM config WHERE key = 'DONATION_ENABLED' AND value = '0') THEN
        RAISE EXCEPTION 'Close donation before reset';
    END IF;
    IF EXISTS (
        SELECT 1 FROM donation_round r
        WHERE r.status NOT IN ('open', 'waiting_minimum', 'settled')
           OR (r.status <> 'settled' AND (
               r.reward_amount <> 0 OR r.burn_amount <> 0
               OR r.settled_at IS NOT NULL
               OR r.selected_ticket_id IS NOT NULL
               OR r.selected_ticket_number IS NOT NULL
               OR r.selected_account_id IS NOT NULL
               OR r.random_value IS NOT NULL
               OR r.selected_index IS NOT NULL
               OR EXISTS (SELECT 1 FROM donation_burn_log WHERE round_id = r.id)
           ))
    ) THEN
        RAISE EXCEPTION 'Unfinished round has settlement records or unexpected round status';
    END IF;
    IF EXISTS (SELECT 1 FROM account_balance_log WHERE type::text IN ('donation_refund', 'donation_reward_reversal'))
       OR EXISTS (SELECT 1 FROM contribution_log WHERE type IN ('donation_contribution_reversal', 'qualification_refund')) THEN
        RAISE EXCEPTION 'Existing reversal records; manual review required';
    END IF;
    IF EXISTS (SELECT 1 FROM contribution_log WHERE type IN ('contribution_transfer_out', 'contribution_transfer_in', 'contribution_burn_pool_transfer')) THEN
        RAISE EXCEPTION 'Contribution transfers or burn pool allocations exist; reconcile before resetting test donations';
    END IF;
    IF EXISTS (
        SELECT 1 FROM account_balance_log
        WHERE type::text IN ('donation', 'donation_reward')
          AND (token::text <> 'SPACE'
               OR (type::text = 'donation' AND amount >= 0)
               OR (type::text = 'donation_reward' AND amount < 0)
               OR balance_after <> balance_before + amount)
    ) OR EXISTS (
        SELECT 1 FROM contribution_log
        WHERE type IN ('donation_ticket_purchase', 'market_maker_qualification_purchase')
          AND (balance_after <> balance_before + amount
               OR (type = 'donation_ticket_purchase' AND amount < 0)
               OR (type = 'market_maker_qualification_purchase' AND amount >= 0))
    ) THEN
        RAISE EXCEPTION 'Invalid original ledger entries';
    END IF;
    IF EXISTS (
        SELECT 1 FROM donation_round r
        LEFT JOIN LATERAL (
            SELECT count(*) AS tickets, count(DISTINCT account_id) AS people,
                   coalesce(sum(price), 0) AS donated
            FROM donation_ticket WHERE round_id = r.id
        ) t ON true
        WHERE r.ticket_count <> t.tickets OR r.participant_count <> t.people
           OR r.total_space_amount <> t.donated
           OR (r.status = 'settled' AND (
               r.reward_amount < 0 OR r.burn_amount < 0
               OR r.reward_amount + r.burn_amount <> r.total_space_amount
               OR NOT EXISTS (
                   SELECT 1 FROM donation_ticket
                   WHERE id = r.selected_ticket_id AND round_id = r.id
                     AND account_id = r.selected_account_id
                     AND ticket_number = r.selected_ticket_number
               )
           ))
    ) THEN
        RAISE EXCEPTION 'Round/ticket totals or winning ticket mismatch';
    END IF;
    IF EXISTS (
        SELECT 1 FROM market_maker_contribution_qualification q JOIN account a ON a.id = q.account_id
        WHERE a.is_market_maker
    ) THEN
        RAISE EXCEPTION 'An exchanged qualification has a market maker account; resolve its on-chain status first';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM donation_state WHERE id = 1 AND total_processed_burn_space = 0
        AND pending_burn_space = (SELECT coalesce(sum(burn_amount), 0) FROM donation_round WHERE status = 'settled'))
       OR EXISTS (SELECT 1 FROM donation_burn_log WHERE type <> 'round_allocation')
       OR EXISTS (
           SELECT 1 FROM donation_round r
           LEFT JOIN LATERAL (SELECT coalesce(sum(amount), 0) AS amount FROM donation_burn_log WHERE round_id = r.id) b ON true
           WHERE r.burn_amount <> b.amount
       )
       OR EXISTS (SELECT 1 FROM donation_burn_log WHERE round_id IS NULL) THEN
        RAISE EXCEPTION 'Burn totals mismatch or burn already processed';
    END IF;
END $$;

-- Build the adjustment from actual ledger entries, not from today's config.
CREATE TEMP TABLE donation_reset_plan ON COMMIT DROP AS
WITH space_logs AS (
    SELECT account_id,
        coalesce(sum(-amount) FILTER (WHERE type::text = 'donation'), 0) AS refund,
        coalesce(sum(amount) FILTER (WHERE type::text = 'donation_reward'), 0) AS reward
    FROM account_balance_log WHERE type::text IN ('donation', 'donation_reward')
    GROUP BY account_id
), ticket_totals AS (
    SELECT account_id, sum(price) AS refund FROM donation_ticket GROUP BY account_id
), round_rewards AS (
    SELECT selected_account_id AS account_id, sum(reward_amount) AS reward
    FROM donation_round WHERE status = 'settled' GROUP BY selected_account_id
), points_logs AS (
    SELECT account_id,
        coalesce(sum(amount) FILTER (WHERE type = 'donation_ticket_purchase'), 0) AS points,
        coalesce(sum(-amount) FILTER (WHERE type = 'market_maker_qualification_purchase'), 0) AS qualification_refund
    FROM contribution_log WHERE type IN ('donation_ticket_purchase', 'market_maker_qualification_purchase')
    GROUP BY account_id
)
SELECT a.id AS account_id, a.address, a.balance AS space_before,
    a.contribution_balance AS points_before,
    coalesce(s.refund, 0) AS refund, coalesce(s.reward, 0) AS reward,
    coalesce(c.points, 0) AS points, coalesce(c.qualification_refund, 0) AS qualification_refund,
    a.balance + coalesce(s.refund, 0) - coalesce(s.reward, 0) AS space_after,
    a.contribution_balance + coalesce(c.qualification_refund, 0) - coalesce(c.points, 0) AS points_after,
    coalesce(s.refund, 0) = coalesce(t.refund, 0)
      AND coalesce(s.reward, 0) = coalesce(r.reward, 0)
      AND coalesce(c.qualification_refund, 0) = coalesce(q.contribution_price, 0) AS matches
FROM account a
LEFT JOIN space_logs s ON s.account_id = a.id
LEFT JOIN ticket_totals t ON t.account_id = a.id
LEFT JOIN round_rewards r ON r.account_id = a.id
LEFT JOIN points_logs c ON c.account_id = a.id
LEFT JOIN market_maker_contribution_qualification q ON q.account_id = a.id
WHERE s.account_id IS NOT NULL OR t.account_id IS NOT NULL OR r.account_id IS NOT NULL
   OR c.account_id IS NOT NULL OR q.account_id IS NOT NULL;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM donation_reset_plan WHERE NOT matches) THEN
        RAISE EXCEPTION 'User-level donation/reward/qualification ledger mismatch';
    END IF;
    IF EXISTS (
        SELECT 1 FROM contribution_log c
        WHERE (c.type = 'donation_ticket_purchase' AND (
            c.reference_type IS DISTINCT FROM 'donation_round'
            OR NOT EXISTS (SELECT 1 FROM donation_ticket t WHERE t.round_id = c.reference_id AND t.account_id = c.account_id)
        )) OR (c.type = 'market_maker_qualification_purchase' AND (
            c.reference_type IS DISTINCT FROM 'market_maker_qualification'
            OR NOT EXISTS (
                SELECT 1 FROM market_maker_contribution_qualification q
                WHERE q.id = c.reference_id AND q.account_id = c.account_id AND q.contribution_price = -c.amount
            )
        ))
    ) OR EXISTS (
        SELECT 1 FROM donation_ticket t
        WHERE NOT EXISTS (
            SELECT 1 FROM contribution_log c WHERE c.type = 'donation_ticket_purchase'
              AND c.reference_type = 'donation_round' AND c.reference_id = t.round_id AND c.account_id = t.account_id
        )
    ) THEN
        RAISE EXCEPTION 'Contribution source record mismatch';
    END IF;
    IF EXISTS (SELECT 1 FROM donation_reset_plan WHERE space_after < 0 OR points_after < 0) THEN
        RAISE EXCEPTION 'Insufficient SPACE or contribution balance; no reset applied';
    END IF;
END $$;

-- Archive original business data and per-user adjustment plan permanently.
-- CREATE SCHEMA intentionally fails if the script was already committed.
CREATE SCHEMA donation_test_archive;
CREATE TABLE donation_test_archive.rounds AS TABLE donation_round;
CREATE TABLE donation_test_archive.tickets AS TABLE donation_ticket;
CREATE TABLE donation_test_archive.burn_logs AS TABLE donation_burn_log;
CREATE TABLE donation_test_archive.qualifications AS TABLE market_maker_contribution_qualification;
CREATE TABLE donation_test_archive.state AS TABLE donation_state;
CREATE TABLE donation_test_archive.adjustments AS TABLE donation_reset_plan;
CREATE TABLE donation_test_archive.reset_metadata AS
SELECT floor(extract(epoch FROM transaction_timestamp()))::integer AS reset_at;

-- Refund first, then recover rewards; ledger before/after values form a chain.
INSERT INTO account_balance_log (account_id, type, token, amount, balance_before, balance_after, created_at)
SELECT p.account_id, 'donation_refund', 'SPACE', p.refund, p.space_before,
       p.space_before + p.refund, m.reset_at
FROM donation_reset_plan p CROSS JOIN donation_test_archive.reset_metadata m WHERE p.refund > 0;

INSERT INTO account_balance_log (account_id, type, token, amount, balance_before, balance_after, created_at)
SELECT p.account_id, 'donation_reward_reversal', 'SPACE', -p.reward, p.space_before + p.refund,
       p.space_after, m.reset_at
FROM donation_reset_plan p CROSS JOIN donation_test_archive.reset_metadata m WHERE p.reward > 0;

INSERT INTO contribution_log (account_id, type, amount, balance_before, balance_after, reference_type, reference_id, created_at)
SELECT p.account_id, 'qualification_refund', p.qualification_refund, p.points_before,
       p.points_before + p.qualification_refund, 'donation_test_reset', NULL, m.reset_at
FROM donation_reset_plan p CROSS JOIN donation_test_archive.reset_metadata m WHERE p.qualification_refund > 0;

INSERT INTO contribution_log (account_id, type, amount, balance_before, balance_after, reference_type, reference_id, created_at)
SELECT p.account_id, 'donation_contribution_reversal', -p.points, p.points_before + p.qualification_refund,
       p.points_after, 'donation_test_reset', NULL, m.reset_at
FROM donation_reset_plan p CROSS JOIN donation_test_archive.reset_metadata m WHERE p.points > 0;

UPDATE account a SET balance = p.space_after, contribution_balance = p.points_after
FROM donation_reset_plan p WHERE a.id = p.account_id;

-- Keep both original and reversal ledgers. Clear test operational data only.
DELETE FROM donation_burn_log;
DELETE FROM donation_ticket;
DELETE FROM donation_round;
DELETE FROM market_maker_contribution_qualification;
UPDATE donation_state SET pending_burn_space = 0, total_processed_burn_space = 0,
    updated_at = (SELECT reset_at FROM donation_test_archive.reset_metadata) WHERE id = 1;

-- Review totals in base units (wei). Donation remains disabled; freeze states remain unchanged.
SELECT count(*) AS affected_accounts, coalesce(sum(refund),0) AS space_refunded_wei,
    coalesce(sum(reward),0) AS reward_recovered_wei,
    coalesce(sum(points),0) AS contribution_reversed_wei,
    coalesce(sum(qualification_refund),0) AS qualification_refunded_wei
FROM donation_reset_plan;

COMMIT;

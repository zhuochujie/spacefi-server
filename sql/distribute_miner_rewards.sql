CREATE OR REPLACE PROCEDURE distribute_miner_rewards()
LANGUAGE plpgsql
AS $$
DECLARE
current_timestamp_sec integer;
miner_count integer;
miner_account_count integer;
miner_reward_total numeric;
raw_team_account_count integer;
raw_team_reward_total numeric;
team_allocation_count integer;
team_account_count integer;
team_reward_total numeric;
lost_team_reward_total numeric;
team_reward_bp numeric;
contribution_acceleration_ratio numeric;
contribution_wei constant numeric := 1000000000000000000;
burned_contribution_total numeric;
commission_account_count integer;
BEGIN

IF NOT pg_try_advisory_xact_lock(hashtext('distribute_miner_rewards')) THEN
    RAISE EXCEPTION 'DISTRIBUTE_MINER_REWARDS_ALREADY_RUNNING';
END IF;

current_timestamp_sec := EXTRACT(EPOCH FROM NOW())::integer;

SELECT value::numeric
INTO team_reward_bp
FROM config
WHERE key = 'TEAM_REWARD_BP';

IF team_reward_bp IS NULL THEN
    RAISE EXCEPTION 'CONFIG_NOT_FOUND: TEAM_REWARD_BP';
END IF;

SELECT value::numeric INTO contribution_acceleration_ratio
FROM config WHERE key = 'CONTRIBUTION_ACCELERATION_RATIO';

IF contribution_acceleration_ratio IS NULL
   OR contribution_acceleration_ratio <= 0
   OR contribution_acceleration_ratio <> trunc(contribution_acceleration_ratio)
   OR contribution_acceleration_ratio >= 10000000000000000000000000000::numeric THEN
    RAISE EXCEPTION 'INVALID_CONFIG: CONTRIBUTION_ACCELERATION_RATIO';
END IF;

RAISE NOTICE '开始发放奖励，当前秒级时间戳：%', current_timestamp_sec;

-- 1. 计算每台矿机本轮实际矿机奖励
CREATE TEMP TABLE tmp_miner_rewards ON COMMIT DROP AS
SELECT
    am.id AS account_miner_id,
    am.account_id,
    LEAST(
    (current_timestamp_sec - am.last_reward_at)::numeric * am.reward_per_second,
    am.expected_reward - am.produced_reward
    ) AS reward
FROM account_miner am
WHERE am.produced_reward < am.expected_reward
    AND am.last_reward_at < current_timestamp_sec;

SELECT
    COUNT(*),
    COALESCE(SUM(reward), 0)
INTO miner_count, miner_reward_total
FROM tmp_miner_rewards
WHERE reward > 0;

RAISE NOTICE '第1步：计算矿机奖励完成，有奖励的矿机数量：%，矿机奖励总额：%', miner_count, miner_reward_total;

-- 2. 按账户汇总矿机奖励
CREATE TEMP TABLE tmp_account_miner_rewards ON COMMIT DROP AS
SELECT
    account_id,
    SUM(reward) AS reward
FROM tmp_miner_rewards
WHERE reward > 0
GROUP BY account_id;

SELECT COUNT(*)
INTO miner_account_count
FROM tmp_account_miner_rewards;

RAISE NOTICE '第2步：按账户汇总矿机奖励完成，获得矿机奖励的账户数量：%', miner_account_count;

-- 一次性按账户 ID 顺序锁定产出账户和可能获得加速的上级。
-- 燃烧池划转与用户互转也使用账户行锁，不能在未加锁时计算燃烧池额度。
PERFORM a.id
FROM account a
WHERE a.id IN (
    SELECT account_id FROM tmp_account_miner_rewards
    UNION
    SELECT ar.superior_id
    FROM tmp_account_miner_rewards t
    JOIN account_relation ar ON ar.subordinate_id = t.account_id
)
ORDER BY a.id
FOR UPDATE;

-- 3. 写入矿机奖励资金明细：每台矿机一条
INSERT INTO account_balance_log (
    account_id,
    type,
    token,
    amount,
    balance_before,
    balance_after,
    created_at
)
SELECT
    a.id,
    'miner_reward',
    'SPACE',
    t.reward,
    a.balance + COALESCE(
        SUM(t.reward) OVER (
            PARTITION BY t.account_id
            ORDER BY t.account_miner_id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
        ),
        0
    ),
    a.balance + SUM(t.reward) OVER (
        PARTITION BY t.account_id
        ORDER BY t.account_miner_id ASC
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ),
    current_timestamp_sec
FROM account a
JOIN tmp_miner_rewards t ON t.account_id = a.id
WHERE t.reward > 0;

RAISE NOTICE '第3步：矿机奖励资金明细写入完成，写入条数：%', miner_count;

-- 4. 更新账户余额：矿机奖励
UPDATE account a
SET balance = a.balance + t.reward
FROM tmp_account_miner_rewards t
WHERE a.id = t.account_id
    AND t.reward > 0;

RAISE NOTICE '第4步：账户余额更新完成，矿机奖励总额：%', miner_reward_total;

-- 5. 更新矿机自身 produced_reward 和 last_reward_at
UPDATE account_miner am
SET
    produced_reward = am.produced_reward + t.reward,
    last_reward_at = current_timestamp_sec
FROM tmp_miner_rewards t
WHERE am.id = t.account_miner_id
    AND t.reward > 0;

RAISE NOTICE '第5步：矿机 produced_reward 和 last_reward_at 更新完成，更新矿机数量：%', miner_count;

-- 6. 先按上级去重计算佣金层级，避免在关系明细上重复调用 compute_commission_level。
CREATE TEMP TABLE tmp_commission_levels ON COMMIT DROP AS
SELECT
    s.account_id,
    compute_commission_level(s.account_id) AS commission_level
FROM (
    SELECT DISTINCT
        ar.superior_id AS account_id
    FROM tmp_miner_rewards t
    JOIN account_relation ar ON ar.subordinate_id = t.account_id
    WHERE t.reward > 0
) s;

CREATE INDEX idx_tmp_commission_levels_account
ON tmp_commission_levels(account_id);

SELECT COUNT(*)
INTO commission_account_count
FROM tmp_commission_levels
WHERE commission_level > 0;

RAISE NOTICE '第6步：佣金层级计算完成，有佣金层级的上级账户数量：%', commission_account_count;

-- 7. 计算每个上级账户理论团队奖励
CREATE TEMP TABLE tmp_raw_team_rewards ON COMMIT DROP AS
SELECT
    ar.superior_id AS account_id,
    SUM(FLOOR(t.reward * team_reward_bp / 10000)) AS reward
FROM tmp_miner_rewards t
JOIN account_relation ar ON ar.subordinate_id = t.account_id
JOIN tmp_commission_levels cl ON cl.account_id = ar.superior_id
WHERE t.reward > 0
    AND ar.level <= cl.commission_level
GROUP BY ar.superior_id;

SELECT
    COUNT(*),
    COALESCE(SUM(reward), 0)
INTO raw_team_account_count, raw_team_reward_total
FROM tmp_raw_team_rewards
WHERE reward > 0;

RAISE NOTICE '第7步：理论团队奖励计算完成，理论团队奖励账户数量：%，理论团队奖励总额：%', raw_team_account_count, raw_team_reward_total;

-- 8. 原理论团队奖励仍为本轮上限，并受矿机剩余额度与燃烧池限制。
-- 所有金额为 18 位基础单位；div() 使用整数商，避免 numeric 除法舍入越界。
CREATE TEMP TABLE tmp_team_reward_allocations ON COMMIT DROP AS
WITH available_miners AS (
    SELECT
    am.id AS account_miner_id,
    am.account_id,
    am.expected_reward - am.produced_reward AS remaining_reward,
    SUM(am.expected_reward - am.produced_reward) OVER (
        PARTITION BY am.account_id
        ORDER BY am.cycle ASC, am.expected_reward DESC, am.id ASC
        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
    ) AS previous_remaining_reward
    FROM account_miner am
    JOIN tmp_raw_team_rewards tr ON tr.account_id = am.account_id
    WHERE am.produced_reward < am.expected_reward
),
capacity AS (
    SELECT account_id, SUM(remaining_reward) AS remaining_reward
    FROM available_miners GROUP BY account_id
),
burn_budget AS (
    SELECT c.account_id, LEAST(
        a.contribution_burn_balance,
        div(LEAST(tr.reward, c.remaining_reward) * contribution_wei, contribution_acceleration_ratio)
    ) AS contribution
    FROM capacity c
    JOIN tmp_raw_team_rewards tr ON tr.account_id = c.account_id
    JOIN account a ON a.id = c.account_id
    WHERE a.contribution_burn_balance > 0 AND tr.reward > 0
),
capped_rewards AS (
    SELECT account_id,
        div(contribution * contribution_acceleration_ratio, contribution_wei) AS reward
    FROM burn_budget
),
allocated AS (
    SELECT
    am.account_miner_id,
    am.account_id,
    LEAST(
        am.remaining_reward,
        GREATEST(
        0,
        tr.reward - COALESCE(am.previous_remaining_reward, 0)
        )
    ) AS reward
    FROM available_miners am
    JOIN capped_rewards tr ON tr.account_id = am.account_id
)
SELECT
    account_miner_id,
    account_id,
    reward
FROM allocated
WHERE reward > 0;

SELECT
    COUNT(*),
    COALESCE(SUM(reward), 0)
INTO team_allocation_count, team_reward_total
FROM tmp_team_reward_allocations
WHERE reward > 0;

lost_team_reward_total := raw_team_reward_total - team_reward_total;

RAISE NOTICE '第8步：团队奖励按矿机剩余额度分配完成，分配到的矿机数量：%，实际可发放团队奖励总额：%，超出额度未发放团队奖励总额：%',
    team_allocation_count,
    team_reward_total,
    lost_team_reward_total;

-- 9. 按实际分配额计算最小需要消耗的贡献值，未释放不扣除。
CREATE TEMP TABLE tmp_account_team_rewards ON COMMIT DROP AS
SELECT
    account_id,
    SUM(reward) AS reward,
    div(SUM(reward) * contribution_wei + contribution_acceleration_ratio - 1,
        contribution_acceleration_ratio) AS burned_contribution
FROM tmp_team_reward_allocations
GROUP BY account_id;

SELECT COUNT(*)
INTO team_account_count
FROM tmp_account_team_rewards;

SELECT COALESCE(SUM(burned_contribution), 0)
INTO burned_contribution_total
FROM tmp_account_team_rewards;

RAISE NOTICE '第9步：实际团队加速按账户汇总完成，账户数量：%，消耗贡献值：%', team_account_count, burned_contribution_total;

-- 防御性检查：若任一实际结果超出原额度或燃烧池余额，整个事务回滚。
IF EXISTS (
    SELECT 1 FROM tmp_account_team_rewards t
    JOIN account a ON a.id = t.account_id
    JOIN tmp_raw_team_rewards tr ON tr.account_id = t.account_id
    WHERE t.burned_contribution <= 0
       OR t.burned_contribution > a.contribution_burn_balance
       OR t.reward > tr.reward
       OR t.reward > div(t.burned_contribution * contribution_acceleration_ratio, contribution_wei)
) THEN
    RAISE EXCEPTION 'CONTRIBUTION_ACCELERATION_LIMIT_EXCEEDED';
END IF;

-- 10. 写入团队奖励资金明细：每个账户一条
INSERT INTO account_balance_log (
    account_id,
    type,
    token,
    amount,
    balance_before,
    balance_after,
    created_at
)
SELECT
    a.id,
    'team_reward',
    'SPACE',
    t.reward,
    a.balance,
    a.balance + t.reward,
    current_timestamp_sec
FROM account a
JOIN tmp_account_team_rewards t ON t.account_id = a.id
WHERE t.reward > 0;

RAISE NOTICE '第10步：团队奖励资金明细写入完成，写入条数：%', team_account_count;

-- 11. 写入实际消耗流水，原子扣个人燃烧池并增加全网待销毁贡献值。
INSERT INTO contribution_burn_log (
    account_id, type, amount, balance_before, balance_after, accelerated_space, created_at
)
SELECT a.id, 'burn', -t.burned_contribution,
    a.contribution_burn_balance, a.contribution_burn_balance - t.burned_contribution,
    t.reward, current_timestamp_sec
FROM account a
JOIN tmp_account_team_rewards t ON t.account_id = a.id;

UPDATE account a
SET balance = a.balance + t.reward,
    contribution_burn_balance = a.contribution_burn_balance - t.burned_contribution
FROM tmp_account_team_rewards t
WHERE a.id = t.account_id
    AND t.reward > 0;

IF burned_contribution_total > 0 THEN
    UPDATE contribution_burn_state
    SET pending_burn_contribution = pending_burn_contribution + burned_contribution_total,
        updated_at = current_timestamp_sec
    WHERE id = 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CONTRIBUTION_BURN_STATE_NOT_FOUND';
    END IF;
END IF;

RAISE NOTICE '第11步：账户余额及燃烧池更新完成，团队加速释放总额：%，新增全网待销毁贡献值：%', team_reward_total, burned_contribution_total;

-- 12. 团队奖励也增加上级自己的矿机 produced_reward
UPDATE account_miner am
SET produced_reward = am.produced_reward + t.reward
FROM tmp_team_reward_allocations t
WHERE am.id = t.account_miner_id
    AND t.reward > 0;

RAISE NOTICE '第12步：团队奖励已增加到上级矿机 produced_reward，更新矿机数量：%', team_allocation_count;
RAISE NOTICE '奖励发放完成，矿机奖励总额：%，团队奖励实际发放总额：%，团队奖励未发放总额：%',
    miner_reward_total,
    team_reward_total,
    lost_team_reward_total;
END;
$$;

# 生态与游戏分层

## 公共层

`src/ecosystem` 管理整个生态的贡献值资产和资格兑换，与任何单个游戏的轮次无关。

- `ContributionService`：贡献值发放、余额调整、用户转账和流水查询。
- `EcosystemService`：用户生态资产概览、资格判断和资格兑换。
- 公共用户接口：`GET /ecosystem/overview`、`GET /ecosystem/contribution-logs`、`POST /ecosystem/contribution-transfer`、`POST /ecosystem/market-maker-qualification`。

数据库继续使用 `account.contribution_balance`、`contribution_log` 和 `market_maker_contribution_qualification`，不是每个游戏单独建一份贡献值余额。已有流水类型和配置 key 保持不变。当前资格兑换的开放条件暂保留原业务规则；转账和余额查询不依赖捐献开关。

## 游戏层

`src/donation` 只管理捐献的凭证、游戏轮次、SPACE 支付及回馈结算。其他生态游戏应创建各自的业务模块，并引入 `EcosystemCoreModule`。

所有游戏通过公共服务发放贡献值。游戏自行计算本次获得的贡献值（18 位基础单位）、验证游戏业务和保存来源记录，然后在**同一个数据库事务**中调用：

```typescript
const contributionBalance = await contributionService.grantGamePoints(
  manager,
  accountId,
  earnedPointsWei,
  { referenceType: 'example_game', referenceId: gameRecord.id },
);
```

游戏必须先保证其业务记录不会重复发奖；公共服务负责账户行锁、余额上限检查和实际贡献值流水。新游戏使用 `game_reward` 类型标记来源，捐献保留 `donation_ticket_purchase` 与 `donation_round` 引用，确保旧流水和测试冲正 SQL 口径不变。

用户端的生态游戏入口列表独立于公共资产查询；新增游戏不需要修改贡献值余额结构或捐献模块。

## 贡献值燃烧池与矿机团队加速

每个账户拥有独立的燃烧池余额（`account.contribution_burn_balance`）。生态划转将普通贡献值转入个人燃烧池，不可转回，不产生即时 SPACE 奖励。普通流水记录划转支出，`contribution_burn_log` 保存池内划转、实际消耗及加速 SPACE。

矿机定时发放时，仍按原团队层级、`TEAM_REWARD_BP` 和未出局矿机剩余额度计算上限。实际奖励还受燃烧池余额及 `CONTRIBUTION_ACCELERATION_RATIO` 限制，比例为 18 位基础单位（默认 `4000000000000000000`）。只有实际成功释放的奖励才消耗贡献值，未消耗余额保留，不累计未获得的团队奖励。SPACE 仍在原 `team_reward` 类别记录，原矿机排序保持不变。

上线前先完成旧模式的奖励发放，暂停 Worker、后台手动发放和用户写入，依次执行 `sql/add_contribution_burn_pool.sql`、`sql/distribute_miner_rewards.sql`，再启动新版服务。旧用户燃烧池默认 0，不修改历史奖励或矿机预期产出。

实际加速消耗时，在同一事务中将贡献值增加到全网待销毁计数 `contribution_burn_state.pending_burn_contribution`（单行 id=1）。这是等待以后链上销毁的数量，不代表已经链上销毁。以后对接链上转出时需要独立的签名及确认流程，并从该全局待销毁余额扣减；本次不实现提链。

查询全网当前待销毁量：`SELECT pending_burn_contribution FROM contribution_burn_state WHERE id = 1;`（18 位基础单位）。历史消耗总量可通过 `contribution_burn_log` 中的 `burn` 记录核对，该表没有账户级联删除。重复执行初始化迁移不会重置全网待销毁余额。

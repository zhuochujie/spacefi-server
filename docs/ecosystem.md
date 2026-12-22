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

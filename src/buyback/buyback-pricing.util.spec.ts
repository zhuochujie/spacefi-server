import {
  calculateMakerBuyQuote,
  calculateUserSellQuote,
  getMakerBuyPrice,
  getUserSellPrice,
  type MakerBuyPricingConfig,
  type UserSellPricingConfig,
} from './buyback-pricing.util';

const WEI = 10n ** 18n;
const space = (value: number) => BigInt(value) * WEI;
const price = (hundredths: number) => (BigInt(hundredths) * WEI) / 100n;

const userConfig: UserSellPricingConfig = {
  defaultPrice: price(20),
  tier1EndAmount: space(1_000),
  tier1StepAmount: space(100),
  tier1StepDecrease: price(1),
  tier2EndAmount: space(10_000),
  tier2StepAmount: space(1_000),
  tier2StepDecrease: price(1),
  fixedPrice: price(5),
  tier1BurnBp: 2_500n,
  tier2BurnBp: 5_000n,
  tier3BurnBp: 8_000n,
};

const makerConfig: MakerBuyPricingConfig = {
  defaultPrice: price(40),
  firstStepAmount: space(1_000),
  firstStepIncrease: price(20),
  stepAmount: space(2_000),
  stepIncrease: price(1),
};

describe('buyback pricing', () => {
  it.each([
    [0, 20],
    [100, 19],
    [900, 11],
    [1_000, 10],
    [2_000, 9],
    [5_000, 6],
    [6_000, 5],
    [10_000, 5],
    [29_999, 5],
  ])('prices user sell cursor %s at %s cents', (cursor, cents) => {
    expect(getUserSellPrice(space(cursor), userConfig)).toBe(price(cents));
  });

  it('splits user price and burn tiers in one trade', () => {
    const quote = calculateUserSellQuote(space(6_000), 0n, userConfig);
    expect(quote.totalUsdt).toBe(space(555));
    expect(quote.burnAmount).toBe(space(2_750));
    expect(quote.poolSpaceAmount).toBe(space(3_250));
  });

  it('calculates the complete first 30,000 SPACE price curve', () => {
    const quote = calculateUserSellQuote(space(30_000), 0n, userConfig);
    expect(quote.totalUsdt).toBe(space(1_755));
    expect(quote.burnAmount).toBe(space(20_750));
    expect(quote.poolSpaceAmount).toBe(space(9_250));
  });

  it('keeps fixed price and burn ratio beyond the daily maximum', () => {
    const quote = calculateUserSellQuote(
      space(1_000),
      space(30_000),
      userConfig,
    );
    expect(quote.totalUsdt).toBe(space(50));
    expect(quote.burnAmount).toBe(space(800));
    expect(quote.poolSpaceAmount).toBe(space(200));
  });

  it.each([
    [0, 40],
    [999, 40],
    [1_000, 60],
    [2_999, 60],
    [3_000, 61],
    [5_000, 62],
  ])('prices maker buy cursor %s at %s cents', (cursor, cents) => {
    expect(getMakerBuyPrice(space(cursor), makerConfig)).toBe(price(cents));
  });

  it('splits the maker first price jump', () => {
    const quote = calculateMakerBuyQuote(space(1_500), 0n, makerConfig);
    expect(quote.totalUsdt).toBe(space(700));
  });

  it('continues increasing the maker price without a cap', () => {
    expect(getMakerBuyPrice(space(100_000), makerConfig)).toBe(price(109));
  });
});

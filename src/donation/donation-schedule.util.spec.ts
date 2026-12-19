import { donationPurchaseError, nextDonationSettlementAt } from './donation-schedule.util';

const seconds = (iso: string) => Date.parse(iso) / 1000;

describe('nextDonationSettlementAt', () => {
  it.each([
    ['2026-12-19T03:59:59+08:00', '2026-12-19T04:00:00+08:00'],
    ['2026-12-19T04:00:00+08:00', '2026-12-19T12:00:00+08:00'],
    ['2026-12-19T08:00:00+08:00', '2026-12-19T12:00:00+08:00'],
    ['2026-12-19T12:00:00+08:00', '2026-12-19T20:00:00+08:00'],
    ['2026-12-19T16:00:00+08:00', '2026-12-19T20:00:00+08:00'],
    ['2026-12-19T20:00:00+08:00', '2026-12-20T04:00:00+08:00'],
    ['2026-12-19T23:59:59+08:00', '2026-12-20T04:00:00+08:00'],
    ['2026-12-20T00:00:00+08:00', '2026-12-20T04:00:00+08:00'],
  ])('aligns %s to %s', (from, to) => {
    expect(nextDonationSettlementAt(seconds(from), 28800)).toBe(seconds(to));
  });
});

describe('donation purchase cutoff', () => {
  it.each([
    [121, null],
    [120, 'DONATION_PURCHASE_CLOSED'],
    [119, 'DONATION_PURCHASE_CLOSED'],
    [1, 'DONATION_PURCHASE_CLOSED'],
    [0, 'DONATION_ROUND_AWAITING_SETTLEMENT'],
    [-1, 'DONATION_ROUND_AWAITING_SETTLEMENT'],
  ])('handles %s seconds remaining', (remaining, expected) => {
    expect(donationPurchaseError(1000 - remaining, 1000)).toBe(expected);
  });
});

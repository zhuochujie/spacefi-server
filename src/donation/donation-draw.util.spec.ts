import { donationDrawPool } from './donation-draw.util';

describe('donation draw candidate pool', () => {
  it('keeps per-ticket weighting only among eligible wallets when any remain', () => {
    expect(donationDrawPool(50, 3, [21, 24])).toEqual({
      ticketCount: 3,
      excludedAccountIds: [21, 24],
    });
  });

  it('uses the full pool when every participating wallet won recently', () => {
    expect(donationDrawPool(50, 0, [21, 24])).toEqual({
      ticketCount: 50,
      excludedAccountIds: [],
    });
  });

  it('uses the full pool if no prior winners exist', () => {
    expect(donationDrawPool(50, 50, [])).toEqual({
      ticketCount: 50,
      excludedAccountIds: [],
    });
  });
});

const BEIJING_OFFSET_SECONDS = 8 * 3600;
const FIRST_SETTLEMENT_HOUR_SECONDS = 4 * 3600;
const PURCHASE_CUTOFF_SECONDS = 120;

export function donationPurchaseError(now: number, scheduledAt: number) {
  if (now >= scheduledAt) return 'DONATION_ROUND_AWAITING_SETTLEMENT';
  if (now >= scheduledAt - PURCHASE_CUTOFF_SECONDS)
    return 'DONATION_PURCHASE_CLOSED';
  return null;
}

// With an eight-hour interval, new rounds end at 04:00, 12:00 or
// 20:00 Beijing time. The boundary is strictly after the given timestamp.
export function nextDonationSettlementAt(
  timestamp: number,
  intervalSeconds: number,
) {
  const offset = BEIJING_OFFSET_SECONDS - FIRST_SETTLEMENT_HOUR_SECONDS;
  return (
    (Math.floor((timestamp + offset) / intervalSeconds) + 1) * intervalSeconds -
    offset
  );
}

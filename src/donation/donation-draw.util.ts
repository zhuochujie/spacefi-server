export const RECENT_WINNER_ROUND_COUNT = 10;

export function donationDrawPool(
  totalTicketCount: number,
  eligibleTicketCount: number,
  recentWinnerIds: number[],
) {
  if (!recentWinnerIds.length || !eligibleTicketCount) {
    return { ticketCount: totalTicketCount, excludedAccountIds: [] };
  }
  return { ticketCount: eligibleTicketCount, excludedAccountIds: recentWinnerIds };
}

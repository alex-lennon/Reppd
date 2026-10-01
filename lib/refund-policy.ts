export type CancellationRefundReason =
  | "athlete_cancelled"
  | "runner_cancelled_early"
  | "runner_cancelled_late";

export type CancellationRefund = {
  amountPence: number;
  percentage: 50 | 100;
  reason: CancellationRefundReason;
};

export function cancellationRefund({
  initiatedByAthlete,
  startsAt,
  now = new Date(),
  pricePence,
}: {
  initiatedByAthlete: boolean;
  startsAt: string;
  now?: Date;
  pricePence: number;
}): CancellationRefund {
  if (initiatedByAthlete) {
    return { amountPence: pricePence, percentage: 100, reason: "athlete_cancelled" };
  }

  const hoursUntilStart = (Date.parse(startsAt) - now.getTime()) / (60 * 60 * 1000);
  if (hoursUntilStart >= 24) {
    return {
      amountPence: pricePence,
      percentage: 100,
      reason: "runner_cancelled_early",
    };
  }

  return {
    amountPence: Math.floor(pricePence / 2),
    percentage: 50,
    reason: "runner_cancelled_late",
  };
}

export type CancellationRefundReason =
  | "athlete_cancelled"
  | "runner_cancelled_grace_period"
  | "runner_cancelled_early"
  | "runner_cancelled_late";

export type CancellationRefund = {
  amountPence: number;
  cancellationFeePence: number;
  reason: CancellationRefundReason;
};

export const RUNNER_CANCELLATION_GRACE_MS = 60 * 60 * 1000;
export const LATE_CANCELLATION_FEE_PENCE = 1000;

export function cancellationRefund({
  initiatedByAthlete,
  startsAt,
  bookedAt,
  now = new Date(),
  pricePence,
}: {
  initiatedByAthlete: boolean;
  startsAt: string;
  bookedAt: string;
  now?: Date;
  pricePence: number;
}): CancellationRefund {
  if (initiatedByAthlete) {
    return { amountPence: pricePence, cancellationFeePence: 0, reason: "athlete_cancelled" };
  }

  const elapsedSinceBooking = now.getTime() - Date.parse(bookedAt);
  if (elapsedSinceBooking >= 0 && elapsedSinceBooking <= RUNNER_CANCELLATION_GRACE_MS) {
    return { amountPence: pricePence, cancellationFeePence: 0, reason: "runner_cancelled_grace_period" };
  }

  const hoursUntilStart = (Date.parse(startsAt) - now.getTime()) / (60 * 60 * 1000);
  if (hoursUntilStart >= 24) {
    return {
      amountPence: pricePence,
      cancellationFeePence: 0,
      reason: "runner_cancelled_early",
    };
  }

  const cancellationFeePence = Math.min(LATE_CANCELLATION_FEE_PENCE, Math.max(0, pricePence));
  return {
    amountPence: Math.max(0, pricePence - cancellationFeePence),
    cancellationFeePence,
    reason: "runner_cancelled_late",
  };
}

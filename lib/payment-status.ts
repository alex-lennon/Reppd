export type ReppdPaymentStatus =
  | "unpaid"
  | "paid"
  | "failed"
  | "refund_pending"
  | "refunded"
  | "refund_failed";

export function paymentStatusForRefund(
  status: string | null | undefined,
): Extract<ReppdPaymentStatus, "refund_pending" | "refunded" | "refund_failed"> {
  if (status === "succeeded") return "refunded";
  if (status === "failed" || status === "canceled") return "refund_failed";
  return "refund_pending";
}

export function paymentStatusMessage(
  status: string | null | undefined,
  bookingStatus: string,
) {
  switch (status) {
    case "not_required":
      return "Free session. No payment required.";
    case "paid":
      return ["cancelled", "declined"].includes(bookingStatus)
        ? "Payment received. Refund status is being checked."
        : "Payment received.";
    case "refund_pending":
      return "Refund in progress. Stripe is processing the refund.";
    case "refunded":
      return "Payment refunded.";
    case "refund_failed":
      return "Refund failed. Please contact REPPD support.";
    case "failed":
      return "Payment was not completed. No payment was taken.";
    default:
      return ["cancelled", "declined"].includes(bookingStatus)
        ? "No payment was taken."
        : "Payment not completed.";
  }
}

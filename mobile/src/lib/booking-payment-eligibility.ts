import type { BookingRecord } from './bookings';

// Match the existing mobile payment-sheet endpoint's preconditions. This is
// only a UI guard; authorization and the payment attempt remain server-owned.
export function canContinueBookingPayment(booking: BookingRecord, userId: string, now = Date.now()) {
  return Boolean(userId) && booking.runner_id === userId && booking.status === 'confirmed'
    && Number.isFinite(now) && Date.parse(booking.starts_at) > now
    && Number.isInteger(booking.price_pence) && booking.price_pence > 0
    && ['unpaid', 'failed'].includes(booking.payment_status);
}

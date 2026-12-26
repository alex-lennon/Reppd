import { supabase } from '@/lib/supabase';
import type { Booking, Member } from '@/lib/types';

export type BookingPerspective = 'runner' | 'athlete';
export type BookingRecord = Booking & {
  athlete_name: string | null;
  runner_name: string | null;
  title: string;
  price_pence: number;
};

export type BookingDetail = BookingRecord & {
  created_at: string;
  reschedule_starts_at: string | null;
  reschedule_requested_by: string | null;
  refunded_amount_pence: number | null;
  notes: string | null;
  summary_status: string | null;
};

export const bookingIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function getBookingDetail(userId: string, bookingId: string) {
  if (!bookingIdPattern.test(bookingId) || !bookingIdPattern.test(userId)) return { data: null, error: null };
  const result = await supabase
    .from('bookings')
    .select('id,starts_at,ends_at,status,payment_status,athlete_id,runner_id,athlete_name,runner_name,title,price_pence,created_at,reschedule_starts_at,reschedule_requested_by,refunded_amount_pence,notes,summary_status')
    .eq('id', bookingId)
    .or(`runner_id.eq.${userId},athlete_id.eq.${userId}`)
    .maybeSingle<BookingDetail>();
  // Keep the detail private even if an upstream response unexpectedly includes another row.
  if (result.error || !result.data || result.data.id !== bookingId || (result.data.runner_id !== userId && result.data.athlete_id !== userId))
    return { data: null, error: result.error };
  return result;
}

export function bookingPaymentMessage(status: string, bookingStatus: string) {
  switch (status) {
    case 'not_required': return 'Free session. No payment required.';
    case 'paid': return ['cancelled', 'declined'].includes(bookingStatus) ? 'Payment received. Refund status is being checked.' : 'Payment received.';
    case 'refund_pending': return 'Refund in progress.';
    case 'refunded': return 'Payment refunded.';
    case 'refund_failed': return 'Refund failed. Contact REPPD support.';
    case 'failed': return 'Payment was not completed. No payment was taken.';
    default: return ['cancelled', 'declined'].includes(bookingStatus) ? 'No payment was taken.' : 'Payment not completed.';
  }
}

export async function getCurrentMember(userId: string) {
  if (!bookingIdPattern.test(userId)) return { data: null, error: null };
  const result = await supabase
    .from('members')
    .select('id,full_name,role')
    .eq('id', userId)
    .maybeSingle<Member>();
  if (result.error || result.data?.id !== userId || !['runner', 'athlete'].includes(result.data.role))
    return { data: null, error: result.error };
  return result;
}

export async function getBookings(userId: string, perspective: BookingPerspective) {
  if (!bookingIdPattern.test(userId)) return { data: null, error: null };
  const participantColumn = perspective === 'runner' ? 'runner_id' : 'athlete_id';
  const result = await supabase
    .from('bookings')
    .select('id,starts_at,ends_at,status,payment_status,athlete_id,runner_id,athlete_name,runner_name,title,price_pence')
    .eq(participantColumn, userId)
    .order('starts_at', { ascending: false })
    .limit(100)
    .returns<BookingRecord[]>();
  // Reject any unexpected private records, including the user's other
  // booking perspective. The database's participant RLS remains authoritative.
  return { data: result.error ? null : result.data?.filter(row => row?.[participantColumn] === userId && bookingIdPattern.test(row.id)) ?? [], error: result.error };
}

export async function getRunnerPaymentBooking(userId: string, bookingId: string) {
  if (!bookingIdPattern.test(userId) || !bookingIdPattern.test(bookingId)) return { data: null, error: null };
  const result = await supabase
    .from('bookings')
    .select('id,starts_at,ends_at,status,payment_status,athlete_id,runner_id,athlete_name,runner_name,title,price_pence')
    .eq('id', bookingId)
    .eq('runner_id', userId)
    .maybeSingle<BookingRecord>();
  if (result.error || result.data?.id !== bookingId || result.data.runner_id !== userId)
    return { data: null, error: result.error };
  return result;
}

export async function getUpcomingCalls(userId: string, now = new Date()) {
  return supabase
    .from('bookings')
    .select('id,starts_at,ends_at,status,payment_status,athlete_id,runner_id,athlete_name,runner_name,title,price_pence')
    .or(`runner_id.eq.${userId},athlete_id.eq.${userId}`)
    .eq('status', 'confirmed')
    .or('payment_status.eq.paid,and(payment_status.eq.not_required,price_pence.eq.0)')
    .gt('ends_at', now.toISOString())
    .order('starts_at', { ascending: true })
    .limit(100)
    .returns<BookingRecord[]>();
}

export function callAccess(booking: BookingRecord, now: number) {
  const starts = Date.parse(booking.starts_at);
  const ends = Date.parse(booking.ends_at);
  const settled = booking.payment_status === 'paid' || (booking.payment_status === 'not_required' && booking.price_pence === 0);
  if (booking.status !== 'confirmed' || !settled || !Number.isFinite(starts) || !Number.isFinite(ends) || ends <= starts)
    return { state: 'unavailable' } as const;
  if (now >= ends) return { state: 'ended' } as const;
  const opensAt = starts - 15 * 60_000;
  if (now < opensAt) return { state: 'soon', opensAt } as const;
  return { state: 'ready' } as const;
}

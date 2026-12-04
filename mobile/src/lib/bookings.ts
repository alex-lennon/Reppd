import { supabase } from '@/lib/supabase';
import type { Booking, Member } from '@/lib/types';

export type BookingPerspective = 'runner' | 'athlete';
export type BookingRecord = Booking & {
  athlete_name: string | null;
  runner_name: string | null;
  title: string;
  price_pence: number;
};

export async function getCurrentMember(userId: string) {
  return supabase
    .from('members')
    .select('id,full_name,role')
    .eq('id', userId)
    .maybeSingle<Member>();
}

export async function getBookings(userId: string, perspective: BookingPerspective) {
  const participantColumn = perspective === 'runner' ? 'runner_id' : 'athlete_id';
  return supabase
    .from('bookings')
    .select('id,starts_at,ends_at,status,payment_status,athlete_id,runner_id,athlete_name,runner_name,title,price_pence')
    .eq(participantColumn, userId)
    .order('starts_at', { ascending: false })
    .limit(100)
    .returns<BookingRecord[]>();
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

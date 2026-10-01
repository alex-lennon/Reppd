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

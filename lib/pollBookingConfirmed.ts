import { supabase } from '@/lib/supabase';

const POLL_ATTEMPTS = 5;
const POLL_DELAY_MS = 1500;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// The webhook usually lands within a second or two of the redirect, but
// isn't guaranteed to beat the client back here, so we poll briefly.
export async function pollBookingConfirmed(bookingId: string): Promise<boolean> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    await sleep(POLL_DELAY_MS);
    const { data: booking } = await supabase.from('bookings').select('status').eq('id', bookingId).single();
    if (booking?.status === 'confirmed') {
      return true;
    }
  }
  return false;
}

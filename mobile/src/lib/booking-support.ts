import type { BookingDetail } from './bookings';

type SupportBooking = Pick<BookingDetail, 'id' | 'runner_id' | 'athlete_id' | 'status' | 'starts_at'>;
const supportAddress = 'alexlennon1500@gmail.com'; // Same address as the live website Support and Safety pages.

export function athleteNoShowDraft(booking: SupportBooking, userId: string, now: number): string | null {
  const start = Date.parse(booking.starts_at);
  if (!userId || booking.runner_id !== userId || booking.status !== 'confirmed'
    || !Number.isFinite(now) || !Number.isFinite(start) || start >= now
    || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(booking.id)) return null;
  const subject = 'REPPD athlete no-show';
  // Only a booking reference and scheduled date go into the draft. No private
  // notes, other participant names, call links, tokens, or payment information.
  const body = `Booking reference: ${booking.id}\r\nScheduled time (UTC): ${new Date(start).toISOString()}\r\n\r\nPlease review this missed call.\r\n\r\n`;
  return `mailto:${supportAddress}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

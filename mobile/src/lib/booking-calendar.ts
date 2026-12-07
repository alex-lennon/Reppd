import type { BookingDetail } from './bookings';

type CalendarBooking = Pick<BookingDetail, 'status' | 'runner_id' | 'athlete_id' | 'title' | 'starts_at' | 'ends_at'>;

export function bookingCalendarEvent(booking: CalendarBooking, userId: string) {
  if (!userId || (booking.runner_id !== userId && booking.athlete_id !== userId) || booking.status !== 'confirmed') return null;
  const start = Date.parse(booking.starts_at);
  const end = Date.parse(booking.ends_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return {
    title: 'REPPD: ' + (booking.title?.trim() || 'Session'),
    startDate: new Date(start).toISOString(),
    endDate: new Date(end).toISOString(),
    // Shared calendars can be visible to other people. Never include the
    // video-room address, account identifiers, booking notes or any payments.
    notes: 'Join the private call from your REPPD account.',
  };
}
export type BookingCalendarEvent = NonNullable<ReturnType<typeof bookingCalendarEvent>>;

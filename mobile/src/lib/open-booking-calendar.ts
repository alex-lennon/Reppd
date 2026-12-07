import type { BookingCalendarEvent } from './booking-calendar';

export const supportsBookingCalendar: boolean = false;

export async function openBookingCalendar(_event: BookingCalendarEvent): Promise<boolean> {
  throw new Error('Native calendar not available.');
}

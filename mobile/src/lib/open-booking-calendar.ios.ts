import { Platform } from 'react-native';
import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import type { BookingCalendarEvent } from './booking-calendar';

// iOS 17+ allows the system editor without granting access to any calendars.
export const supportsBookingCalendar = Number.parseInt(String(Platform.Version), 10) >= 17;

export async function openBookingCalendar(event: BookingCalendarEvent): Promise<boolean> {
  const result = await createEventInCalendarAsync(event);
  return result.action === 'saved';
}

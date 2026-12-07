const assert = require('node:assert/strict');
const { test } = require('node:test');
const { bookingCalendarEvent } = require('../src/lib/booking-calendar.ts');

const booking = {
  status: 'confirmed', runner_id: 'runner', athlete_id: 'coach', title: 'Race pacing',
  starts_at: '2027-06-18T19:00:00+01:00', ends_at: '2027-06-18T19:30:00+01:00',
  reschedule_starts_at: '2027-06-19T19:00:00+01:00', notes: 'Private booking note',
  video_room_url: 'https://private.example.invalid/private-video', price_pence: 4500,
};
const expected = {
  title: 'REPPD: Race pacing', startDate: '2027-06-18T18:00:00.000Z', endDate: '2027-06-18T18:30:00.000Z',
  notes: 'Join the private call from your REPPD account.',
};

test('both participants receive the confirmed time, not a proposed reschedule or private details', () => {
  for (const user of ['runner','coach']) assert.deepEqual(bookingCalendarEvent(booking, user), expected);
});
test('guests, other accounts and unconfirmed bookings have no calendar event', () => {
  for (const user of ['', 'someone-else']) assert.equal(bookingCalendarEvent(booking, user), null);
  for (const status of ['requested','cancelled','declined']) assert.equal(bookingCalendarEvent({...booking,status}, 'runner'), null);
});
test('invalid and inverted timestamps are not offered', () => {
  assert.equal(bookingCalendarEvent({...booking, starts_at:'unknown'},'runner'), null);
  assert.equal(bookingCalendarEvent({...booking, ends_at:'unknown'},'runner'), null);
  assert.equal(bookingCalendarEvent({...booking, ends_at:booking.starts_at},'runner'), null);
});

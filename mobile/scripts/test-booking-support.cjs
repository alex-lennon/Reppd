const assert = require('node:assert/strict');
const { test } = require('node:test');
const { athleteNoShowDraft } = require('../src/lib/booking-support.ts');

const booking = {
  id: '00000000-0000-4000-8000-000000000055',
  status: 'confirmed', runner_id: 'runner', athlete_id: 'athlete',
  starts_at: '2027-06-18T19:00:00+01:00',
  title: 'Untrusted subject\r\nBcc: another@example.invalid',
  notes: 'Private notes', runner_name: 'Private runner name',
  video_room_url: 'https://private.example.invalid', price_pence: 4500,
};
const now = Date.parse('2027-06-18T18:15:00Z');

test('only the booking reference and UTC start enter the support draft', () => {
  const url = new URL(athleteNoShowDraft(booking, 'runner', now));
  assert.equal(url.protocol, 'mailto:');
  assert.equal(url.pathname, 'alexlennon1500@gmail.com');
  assert.deepEqual([...url.searchParams.keys()], ['subject', 'body']);
  assert.equal(url.searchParams.get('subject'), 'REPPD athlete no-show');
  assert.equal(url.searchParams.get('body'), 'Booking reference: 00000000-0000-4000-8000-000000000055\r\nScheduled time (UTC): 2027-06-18T18:00:00.000Z\r\n\r\nPlease review this missed call.\r\n\r\n');
});
test('only the actual runner can report a confirmed call after its start', () => {
  for (const user of ['', 'athlete', 'other']) assert.equal(athleteNoShowDraft(booking, user, now), null);
  for (const status of ['cancelled', 'declined', 'requested']) assert.equal(athleteNoShowDraft({...booking,status},'runner',now),null);
  for (const time of [Date.parse(booking.starts_at),now-60*60*1000,NaN]) assert.equal(athleteNoShowDraft(booking,'runner',time),null);
});
test('malformed booking references and timestamps are rejected', () => {
  assert.equal(athleteNoShowDraft({...booking,id:'id?bcc=other@example.invalid'},'runner',now),null);
  assert.equal(athleteNoShowDraft({...booking,starts_at:'invalid'},'runner',now),null);
});

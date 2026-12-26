const assert = require('node:assert/strict');
const { test } = require('node:test');
const { canContinueBookingPayment } = require('../src/lib/booking-payment-eligibility.ts');
const booking = {runner_id:'runner',athlete_id:'athlete',status:'confirmed', payment_status:'unpaid', price_pence:3500, starts_at:'2027-01-01T12:00:00Z'};
const now=Date.parse('2027-01-01T11:00:00Z');
test('only confirmed future positive-priced unpaid or failed runner bookings may continue',()=>{
  assert.equal(canContinueBookingPayment(booking,'runner',now),true);
  assert.equal(canContinueBookingPayment({...booking,payment_status:'failed'},'runner',now),true);
  for(const user of ['', 'athlete','other']) assert.equal(canContinueBookingPayment(booking,user,now),false);
  for(const status of ['requested','cancelled','declined']) assert.equal(canContinueBookingPayment({...booking,status},'runner',now),false);
  for(const payment_status of ['paid','not_required','refund_pending','refund_failed','refunded','unknown']) assert.equal(canContinueBookingPayment({...booking,payment_status},'runner',now),false);
  for(const price_pence of [0,-100,1.25,NaN]) assert.equal(canContinueBookingPayment({...booking,price_pence},'runner',now),false);
  assert.equal(canContinueBookingPayment({...booking,starts_at:'unknown'},'runner',now),false);
  assert.equal(canContinueBookingPayment(booking,'runner',Date.parse(booking.starts_at)),false);
});

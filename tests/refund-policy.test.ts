import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node runs this source directly with type stripping.
import { cancellationRefund } from "../lib/refund-policy.ts";

const startsAt = "2026-10-01T12:00:00.000Z";
const at = (hoursBefore: number) => new Date(Date.parse(startsAt) - hoursBefore * 60 * 60 * 1000);
const bookedAt = "2026-09-29T12:00:00.000Z";

test("cancellations at exactly 24 hours receive a full refund", () => {
  assert.deepEqual(cancellationRefund({ startsAt, bookedAt, now: at(24), pricePence: 10000, initiatedByAthlete: false }), {
    amountPence: 10000,
    cancellationFeePence: 0,
    reason: "runner_cancelled_early",
  });
});

test("cancellations inside 24 hours retain up to £10 for the athlete", () => {
  assert.deepEqual(cancellationRefund({ startsAt, bookedAt, now: at(23.99), pricePence: 10001, initiatedByAthlete: false }), {
    amountPence: 9001,
    cancellationFeePence: 1000,
    reason: "runner_cancelled_late",
  });
});

test("the one-hour grace period gives a full refund", () => {
  const now = at(20);
  assert.deepEqual(cancellationRefund({
    startsAt,
    bookedAt: new Date(now.getTime() - 30 * 60 * 1000).toISOString(),
    now,
    pricePence: 10000,
    initiatedByAthlete: false,
  }), {
    amountPence: 10000,
    cancellationFeePence: 0,
    reason: "runner_cancelled_grace_period",
  });
});

test("late cancellation fee never exceeds the amount paid", () => {
  assert.deepEqual(cancellationRefund({ startsAt, bookedAt, now: at(2), pricePence: 30, initiatedByAthlete: false }), {
    amountPence: 0,
    cancellationFeePence: 30,
    reason: "runner_cancelled_late",
  });
});

test("athlete cancellations always receive a full refund", () => {
  assert.deepEqual(cancellationRefund({
    startsAt,
    bookedAt,
    now: at(1),
    pricePence: 10000,
    initiatedByAthlete: true,
  }), {
    amountPence: 10000,
    cancellationFeePence: 0,
    reason: "athlete_cancelled",
  });
});

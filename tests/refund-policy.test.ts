import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node runs this source directly with type stripping.
import { cancellationRefund } from "../lib/refund-policy.ts";

const startsAt = "2026-10-01T12:00:00.000Z";
const at = (hoursBefore: number) => new Date(Date.parse(startsAt) - hoursBefore * 60 * 60 * 1000);

test("cancellations at exactly 24 hours receive a full refund", () => {
  assert.deepEqual(cancellationRefund({ startsAt, now: at(24), pricePence: 10000, initiatedByAthlete: false }), {
    amountPence: 10000,
    percentage: 100,
    reason: "runner_cancelled_early",
  });
});

test("cancellations inside 24 hours receive a half refund", () => {
  assert.deepEqual(cancellationRefund({ startsAt, now: at(23.99), pricePence: 10001, initiatedByAthlete: false }), {
    amountPence: 5000,
    percentage: 50,
    reason: "runner_cancelled_late",
  });
});

test("athlete cancellations always receive a full refund", () => {
  assert.deepEqual(cancellationRefund({
    startsAt,
    now: at(1),
    pricePence: 10000,
    initiatedByAthlete: true,
  }), {
    amountPence: 10000,
    percentage: 100,
    reason: "athlete_cancelled",
  });
});

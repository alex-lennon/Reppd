import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node runs this source directly with type stripping.
import { safeReturn, ukDate, ukTime } from "../lib/booking.ts";
// @ts-expect-error Node runs this source directly with type stripping.
import { money } from "../lib/athletes.ts";
test("return destination accepts only a booking on this site", () => {
  const path =
    "/book/015bdd76-1d1e-4d32-8e8f-98d4b9c7d621?start=2026-10-25T10%3A00%3A00.000Z";
  assert.equal(safeReturn(path), path);
  for (const value of [
    "https://evil.example",
    "//evil.example",
    "/admin",
    "/book/../admin",
    "/book/015bdd76-1d1e-4d32-8e8f-98d4b9c7d621?next=//evil.example",
    null,
  ])
    assert.equal(safeReturn(value), "/dashboard");
});
test("UK calendar observes summer time and the autumn clock change", () => {
  assert.equal(ukTime("2026-10-24T08:00:00Z"), "09:00");
  assert.equal(ukTime("2026-10-26T09:00:00Z"), "09:00");
  assert.equal(ukDate("2026-09-12T23:30:00Z"), "2026-09-13");
});
test("prices preserve pence", () => {
  assert.equal(money(3050), "£30.50");
  assert.equal(money(3000), "£30");
});

import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node runs this source directly with type stripping.
import { sessionInput, availabilityInput } from "../lib/account-validation.ts";
function form(values: Record<string, string>) {
  const result = new FormData();
  for (const [k, v] of Object.entries(values)) result.set(k, v);
  return result;
}
test("session prices use integer pence and permitted durations", () => {
  assert.deepEqual(
    sessionInput(
      form({
        title: "Race preparation",
        description: "Pacing",
        minutes: "30",
        price: "35.99",
      }),
    ),
    {
      title: "Race preparation",
      description: "Pacing",
      minutes: 30,
      price_pence: 3599,
    },
  );
  for (const minutes of ["0", "20", "45", "NaN"])
    assert.throws(() =>
      sessionInput(
        form({ title: "Session", description: "", minutes, price: "30" }),
      ),
    );
  for (const price of ["0", "-1", "1e3", "12.345", "10000", "NaN"])
    assert.throws(() =>
      sessionInput(
        form({ title: "Session", description: "", minutes: "15", price }),
      ),
    );
});
test("weekly windows reject invalid days and reversed times", () => {
  assert.equal(
    availabilityInput(form({ day: "0", start: "09:00", end: "10:00" }))
      .day_of_week,
    0,
  );
  for (const values of [
    { day: "7", start: "09:00", end: "10:00" },
    { day: "0", start: "10:00", end: "09:00" },
    { day: "0", start: "09:00", end: "09:00" },
    { day: "0", start: "25:00", end: "26:00" },
  ])
    assert.throws(() => availabilityInput(form(values)));
});

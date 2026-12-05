const assert = require("node:assert/strict");
const test = require("node:test");
const { organiseCheckIns } = require("../lib/training-check-ins.ts");

const base = { week_number: 1, status: "planned", runner_note: "", actual_distance_km: null, actual_duration_minutes: null, actual_pace: "", coach_reply: "" };
test("only runner activity on a sent week is due, and existing replies are kept", () => {
  const planned = { ...base, id: "unlogged" };
  const completed = { ...base, id: "completed", status: "completed" };
  const zero = { ...base, id: "zero", actual_distance_km: 0 };
  const modified = { ...base, id: "modified", status: "modified" };
  const missed = { ...base, id: "missed", status: "missed" };
  const noWeek = { ...base, id: "not shared", status: "completed", week_number: 2 };
  const past = { ...base, id: "already replied", status: "completed", coach_reply: "Well done." };
  const legacyReply = { ...base, id: "legacy reply", status: "planned", coach_reply: "Preview note", week_number: 2 };
  const spaces = { ...base, id: "spaces", runner_note: " ", actual_pace: " " };
  const rows = [planned, completed, zero, modified, missed, noWeek, past, legacyReply, spaces];
  const result = organiseCheckIns(rows, new Set([1]));
  assert.deepEqual(result.awaiting.map(r => r.id), ["completed", "zero", "modified", "missed"]);
  assert.deepEqual(result.history, [past, legacyReply]);
  assert.deepEqual(organiseCheckIns(rows, new Set()).awaiting, []);
  assert.equal(rows[1].coach_reply, "");
});

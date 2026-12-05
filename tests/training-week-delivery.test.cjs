const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const vm = require("node:vm");

const planId = "00000000-0000-4000-8000-000000000010";
const coachId = "00000000-0000-4000-8000-000000000001";

function load(file, modules) {
  const filename = path.join(__dirname, "..", file);
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const context = { exports: {}, require: id => modules[id] ?? require(id), FormData,
    fetch: modules.fetch, process: { env: { RESEND_API_KEY: "fake", REPPD_SITE_URL: "https://example.invalid" } } };
  vm.runInNewContext(outputText, context, { filename });
  return context.exports;
}

const { buildTrainingWeekPreview } = load("lib/training-week-preview.ts", {});
const weekRows = [{day_of_week: 0, time_of_day: "AM", title: "Easy run", details: "Run easy"}];
const { fingerprint } = buildTrainingWeekPreview("2 week plan", 2, weekRows);

function fixture({ send = async () => true, role = "athlete", workouts = true, finishError = false, changed = false } = {}) {
  let token;
  let approved = false;
  let mails = 0;
  function query(data) {
    const result = { data, error: null };
    const link = { select: () => link, eq: () => link, in: () => link, order: () => link,
      maybeSingle: async () => result, then: (resolve, reject) => Promise.resolve(result).then(resolve,reject) };
    return link;
  }
  const client = { from: name => {
    if (name === "training_plans") return query({ runner_id: "runner", title: "2 week plan" });
    if (name === "training_plan_sessions") return query(workouts ?
      changed ? [{...weekRows[0], details: "Run less"}] : weekRows : []);
    throw Error(`Unexpected table: ${name}`);
  } };
  const admin = {
    auth: { admin: { getUserById: async () => ({ data: { user: { email: "runner@example.invalid" } } }) } },
    async rpc(name, { p_action, p_token, p_week, p_plan_id, p_coach_id }) {
      assert.equal(name, "change_training_week_delivery");
      assert.equal(p_week, 2);
      assert.equal(p_plan_id, planId);
      assert.equal(p_coach_id, coachId);
      if (approved) return { data: "sent" };
      if (p_action === "claim") {
        if (token) return { data: "pending" };
        token = p_token; return { data: "claimed" };
      }
      assert.equal(token, p_token);
      if (p_action === "release") { token = null; return { data: "released" }; }
      if (finishError) return { error: "storage unavailable" };
      approved = true; token = null; return { data: "sent" };
    },
  };
  const { approvePlanWeek } = load("app/dashboard/athlete/plans/actions.ts", {
    "next/navigation": {}, "next/cache": { revalidatePath: () => {} },
    "@/lib/training-week-preview": { buildTrainingWeekPreview },
    "@/lib/training-offers": { uuidPattern: /^[\da-f-]{36}$/i },
    "@/lib/account": { requireAccount: async () => ({ client, user: { id: coachId }, profile: { role } }) },
    "@/lib/supabase/admin": { adminClient: () => admin },
    "@/lib/booking-email": { sendWeeklyTrainingPlanEmail: async (...args) => {
      assert.equal(args[5], true);
      mails++;
      return send();
    } },
  });
  return {
    approve: (comparison = fingerprint) => { const form = new FormData(); form.set("plan_id", planId); form.set("week_number", "2"); form.set("preview_fingerprint", comparison); return approvePlanWeek({}, form); },
    mails: () => mails, approved: () => approved, claimed: () => !!token,
  };
}

test("double approval calls provider once and only then marks the week approved", async () => {
  let unblock, started;
  const gate = new Promise(resolve => { unblock = resolve; });
  const entered = new Promise(resolve => { started = resolve; });
  const f = fixture({ send: async () => { started(); return gate; } });
  const first = f.approve();
  await entered;
  try {
    assert.equal(f.approved(), false);
    assert.match((await f.approve()).error, /Delivery is already in progress/);
  } finally {
    unblock(true);
  }
  assert.match((await first).message, /Week 2 approved/);
  assert.match((await f.approve()).message, /already approved/);
  assert.equal(f.mails(), 1);
});

test("definite mail rejection unlocks the week but ambiguous delivery does not", async () => {
  let attempts = 0;
  const rejected = fixture({ send: async () => ++attempts > 1 });
  assert.match((await rejected.approve()).error, /try again/);
  assert.equal(rejected.claimed(), false);
  assert.match((await rejected.approve()).message, /Week 2 approved/);
  const uncertain = fixture({ send: async () => { throw Error("connection lost"); } });
  assert.match((await uncertain.approve()).error, /Contact support/);
  assert.match((await uncertain.approve()).error, /Delivery is already in progress/);
  assert.equal(uncertain.mails(), 1);
  assert.equal(uncertain.approved(), false);
});

test("storage failure after acceptance keeps the week unapproved and blocks another email", async () => {
  const f = fixture({ finishError: true });
  assert.match((await f.approve()).error, /could not confirm approval/);
  assert.match((await f.approve()).error, /Delivery is already in progress/);
  assert.equal(f.approved(), false);
  assert.equal(f.mails(), 1);
});

test("empty weeks and runner role never reach the email provider", async () => {
  const empty = fixture({ workouts: false });
  assert.match((await empty.approve()).error, /Add at least one workout/);
  assert.equal(empty.mails(), 0);
  assert.equal(empty.claimed(), false);
  const runner = fixture({ role: "runner" });
  assert.match((await runner.approve()).error, /Coach access/);
  assert.equal(runner.mails(), 0);
});

test("weekly email formats real line breaks and links to Training Plans", async () => {
  let sent;
  const { sendWeeklyTrainingPlanEmail } = load("lib/booking-email.ts", {
    "@/lib/athletes": {}, "@/lib/booking": {},
    fetch: async (_url, request) => { sent = JSON.parse(request.body); return { ok: true }; },
  });
  await sendWeeklyTrainingPlanEmail("runner@example.invalid", "Test runner", "Synthetic plan", 2,
    [{ day: "Monday", period: "AM", title: "Easy run", details: "20 min easy" },
     { day: "Tuesday", period: "PM", title: "Strength", details: "" }], true);
  assert.match(sent.text, /Easy run\n20 min easy\n\nTuesday/);
  assert.match(sent.text, /https:\/\/example\.invalid\/training-plans/);
});

test("approval requires a current preview of the exact emailed workouts", async () => {
  const original = fixture();
  assert.match((await original.approve("")).error, /Open the week preview/);
  assert.equal(original.claimed(), false);
  assert.equal(original.mails(), 0);

  const changed = fixture({ changed: true });
  assert.match((await changed.approve()).error, /workouts changed after you opened/);
  assert.equal(changed.claimed(), false);
  assert.equal(changed.mails(), 0);
  const refreshed = buildTrainingWeekPreview("2 week plan", 2, [{ ...weekRows[0], details: "Run less" }]).fingerprint;
  assert.match((await changed.approve(refreshed)).message, /Week 2 approved/);
  assert.equal(changed.mails(), 1);
});

test("repeat week copies only actual workouts to an empty valid week without changing originals", () => {
  const { copyTrainingWeek } = load("lib/training-week-copy.ts", {});
  const rows = [{week_number:1,title:"Run",day_of_week:1,time_of_day:"PM",details:"5 km"}, {week_number:1,title:" ",day_of_week:2,time_of_day:"AM",details:""}];
  const copy = copyTrainingWeek(rows, 1, 2, 3);
  assert.equal(copy.count, 1);
  assert.equal(copy.sessions[2].week_number, 2);
  assert.equal(copy.sessions[2].time_of_day, "PM");
  assert.equal(copy.sessions[2].details, "5 km");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].week_number, 1);
  assert.equal(copyTrainingWeek(copy.sessions, 1, 2, 3), null);
  assert.equal(copyTrainingWeek(rows, 1, 4, 3), null);
  assert.equal(copyTrainingWeek(rows, 1, 1, 3), null);
});

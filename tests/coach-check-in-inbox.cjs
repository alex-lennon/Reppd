// Run against an isolated local Next build only (no real Supabase or outbound side effects).
const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const app = "http://127.0.0.1:4782";
const db = "http://127.0.0.1:4781";
const path = "/dashboard/athlete/plans";
const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const coach = uuid(1), runner = uuid(2), other = uuid(3);
const plan = { id: uuid(10), title: "10K plan", duration_weeks: 2, status: "active", runner_id: runner, coach_notes: "", request_id: null };
const session = (n, title, opts) => ({
  id: uuid(n), plan_id: plan.id, week_number: 1, day_of_week: 0, time_of_day: "AM",
  title, status: "planned", runner_note: "", actual_distance_km: null, actual_duration_minutes: null,
  actual_pace: "", coach_reply: "", ...opts,
});
let checks, patchCount = 0, problems = [], failLoad, failDraft, draft, rpcCount, uncertainSave;
const draftId = uuid(11);
const template = { ...plan, id: uuid(13), title: "Race template", runner_id: null, status: "template", duration_weeks: 3 };
const locked = { ...plan,id:uuid(12),title:"Waiting for delivery",status:"draft",draft_approval_started_at:"2026-12-01T09:00:00Z" };
const draftHref = id => `${path}?draft=${id}#plan-builder`;

function signedIn(id) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id, aud: "authenticated", role: "authenticated", email: "fixture@example.invalid", app_metadata: {}, user_metadata: {} };
  const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: id, exp, role: "authenticated" })}.fixture`;
  return { name: "sb-127-auth-token", value: "base64-" + encode({ access_token, refresh_token: "fixture", expires_at: exp, token_type: "bearer", user }), url: app };
}

const fixture = http.createServer(async (req, res) => {
  const url = new URL(req.url, db);
  const json = (payload, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(payload));
  };
  const getClaim = () => JSON.parse(Buffer.from(req.headers.authorization.split(".")[1], "base64url").toString());
  try {
    if (url.pathname === "/auth/v1/user") {
      const { sub: id } = getClaim();
      return json({ id, email: "fixture@example.invalid", aud: "authenticated", role: "authenticated" });
    }
    if (url.pathname === "/auth/v1/.well-known/jwks.json") return json({ keys: [] });
    if (!url.pathname.startsWith("/rest/v1/")) return json({}, 404);
    const user = getClaim().sub;
    const table = url.pathname.split("/").at(-1);
    const q = url.searchParams;
    if (table === "members") return json({ id: user, full_name: "Fixture", role: user === runner ? "runner" : "athlete", bio: "" });
    if (table === "edit_training_plan_draft" && url.pathname === "/rest/v1/rpc/edit_training_plan_draft") {
      assert.equal(user,coach);
      assert.equal(req.method,"POST");
      let body = ""; for await (const chunk of req) body += chunk;
      const values = JSON.parse(body);
      assert.equal(values.p_plan_id,draftId);
      assert.equal(values.p_runner_id,runner);
      assert.equal(values.p_coach_id,coach);
      assert.equal(values.p_revision,3);
      assert.equal(values.p_title,"Unsubmitted changes");
      assert.equal(values.p_sessions[0].title,"Keep this workout edit");
      ++rpcCount;
      if (uncertainSave) return json({code:"FIXTURE",message:"No confirmation"},500);
      return json(false);
    }
    if (table === "training_plans") {
      if (!q.has("coach_id")) return json([]);
      assert.equal(q.get("coach_id"), "eq." + user);
      return json(user === coach ? [plan,draft,locked,template].filter(Boolean) : []);
    }
    if (table === "training_plan_email_sends") return json(user === coach ? [{ plan_id: plan.id, week_number: 1 }] : []);
    if (table === "training_plan_offers") return json([]);
    if (table === "training_plan_week_deliveries" || table === "bookings") return json([]);
    if (table === "training_plan_requests") return json(user === coach ? [{
      id: uuid(14), runner_id: runner, runner_name: "Fixture Runner", athlete_name: "Fixture Coach",
      offer_name: "10K plan", duration_weeks: 2, price_pence: 0, runner_note: "", status: "accepted",
    }] : []);
    if (table === "training_plan_sessions") {
      assert.equal(user, coach);
      if (req.method === "PATCH") {
        const id = q.get("id").slice(3);
        const row = checks.find(check => check.id === id);
        assert.ok(row);
        let body = ""; for await (const chunk of req) body += chunk;
        assert.deepEqual(JSON.parse(body), { coach_reply: "Keep it easy." });
        if (++patchCount === 1) return json({ code: "FIXTURE", message: "Temporary failure" }, 400);
        row.coach_reply = "Keep it easy.";
        return json({ id });
      }
      if (q.get("plan_id")==="in.("+template.id+")") {
        assert.equal(req.method, "GET");
        return json([{plan_id:template.id,week_number:1,day_of_week:0,time_of_day:"AM",title:"Template intervals",details:"5 × 800m"}]);
      }
      if (q.get("plan_id")==="eq."+draftId) {
        return failDraft ? json({code:"FIXTURE",message:"Temporary draft failure"},500) : json([
          {week_number:1,day_of_week:0,time_of_day:"AM",title:"Private saved workout",details:"4 × 800m"},
        ]);
      }
      assert.equal(q.get("plan_id"), "eq." + plan.id);
      return failLoad ? json({ code: "FIXTURE", message: "Temporary read failure" }, 500) : json(checks);
    }
    return json([]);
  } catch (e) {
    problems.push(e);
    return json({ message: "Fixture assertion failed" }, 500);
  }
});

async function main() {
  await new Promise(resolve => fixture.listen(4781, "127.0.0.1", resolve));
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "4782"], {
    env: { ...process.env, REPPD_ACCOUNTS_ENABLED: "true", NEXT_PUBLIC_SUPABASE_URL: db,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-publishable", REPPD_SITE_URL: app, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverLog = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => { serverLog += chunk; });
  let browser;
  try {
    for (let i = 0; i < 50; i++) {
      if (await fetch(app + "/robots.txt").then(() => true, () => false)) break;
      if (i === 49 || child.exitCode !== null) throw Error("Next did not start");
      await new Promise(r => setTimeout(r, 200));
    }
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
    async function pageFor(id, width = 390) {
      const ctx = await browser.newContext({ viewport: { width, height: 850 } });
      await ctx.route("**/*", route => route.request().url().startsWith(app + "/") ? route.continue() : route.abort());
      if (id) await ctx.addCookies([signedIn(id)]);
      const page = await ctx.newPage(); page.setDefaultTimeout(10000);
      page.on("pageerror", error => problems.push(error));
      return { ctx, page };
    }
    for (const width of [390, 1440]) {
      checks = [
        session(20, "No check-in"),
        session(21, "Easy miles", { status: "modified", runner_note: "Legs felt good", actual_distance_km: 0 }),
        session(22, "Unshared future workout", { week_number: 2, status: "completed" }),
        session(23, "Previous session", { status: "completed", coach_reply: "Nice one." }),
      ];
      patchCount = 0;
      rpcCount = 0;
      draft = {...plan,id:draftId,title:"Monday draft",status:"draft",draft_revision:3,starts_on:"2027-01-04",support_days:28};
      const { ctx, page } = await pageFor(coach, width);
      await page.goto(app + path);
      const inbox = page.locator("#check-ins");
      await inbox.getByRole("heading", { name: "Check-ins to reply to (1)" }).waitFor();
      await inbox.getByText("Runner logged: 0 km", { exact: true }).waitFor();
      assert.equal(await inbox.getByText("Runner note: Legs felt good", { exact: true }).count(), 1);
      assert.equal(await page.getByRole("textbox", { name: /No check-in|Unshared future/ }).count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const input = inbox.getByRole("textbox", { name: "Reply to Easy miles" });
      const save = inbox.getByRole("button", { name: "Save workout reply" });
      assert.equal(await save.isDisabled(), true);
      await input.fill("Keep it easy.");
      await save.click();
      await inbox.getByRole("alert").getByText("Your reply could not be saved.").waitFor();
      assert.equal(await input.inputValue(), "Keep it easy.");
      await save.click();
      await inbox.getByText("You’re caught up.", { exact: false }).waitFor();
      assert.equal(patchCount, 2);
      const history = page.getByText("Past workout replies (2)", { exact: true });
      await history.click();
      assert.equal(await page.getByRole("textbox", { name: "Reply to Easy miles" }).inputValue(), "Keep it easy.");
      assert.equal(await page.getByRole("textbox", { name: "Reply to Previous session" }).inputValue(), "Nice one.");
      if (width === 390) {
        failLoad = true;
        await page.reload();
        await inbox.getByRole("alert").getByText(/Some check-ins could not be loaded/).waitFor();
        assert.equal(await inbox.getByText("You’re caught up.", { exact: false }).count(), 0);
        failLoad = false;
      }
      await page.goto(app+draftHref(draftId));
      await page.getByRole("heading",{name:"Edit runner draft"}).waitFor();
      const title = page.getByLabel("Plan name");
      const workout = page.getByRole("textbox",{name:"Monday AM workout",exact:true});
      assert.equal(await title.inputValue(),"Monday draft");
      await title.fill("Unsubmitted changes");
      await workout.fill("Keep this workout edit");
      const useTemplate = page.getByLabel("Use template");
      await useTemplate.selectOption(template.id);
      await page.getByText(/Loading this template replaces/).waitFor();
      assert.equal(await workout.inputValue(),"Keep this workout edit");
      assert.equal(await title.inputValue(),"Unsubmitted changes");
      await page.getByRole("button",{name:"Cancel template"}).click();
      assert.equal(await useTemplate.inputValue(),"");
      assert.equal(await workout.inputValue(),"Keep this workout edit");
      assert.equal(await title.inputValue(),"Unsubmitted changes");
      await useTemplate.selectOption(template.id);
      const replace=page.getByRole("button",{name:"Replace with template"});
      await replace.click();
      await page.getByText("Template loaded. Save the plan to keep these changes.").waitFor();
      assert.equal(await workout.inputValue(),"Template intervals");
      assert.equal(await title.inputValue(),"Race template (copy)");
      assert.equal(await page.getByLabel("Weeks",{exact:true}).inputValue(),"3");
      assert.equal(await page.locator('input[name="runner_id"]').inputValue(),runner);
      assert.equal(await page.locator('input[name="draft_id"]').inputValue(),draftId);
      assert.equal(await page.locator('input[name="revision"]').inputValue(),"3");
      assert.equal(rpcCount,0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
      // Reopening before saving still shows the old saved draft.
      await page.reload();
      await page.getByRole("heading",{name:"Edit runner draft"}).waitFor();
      assert.equal(await workout.inputValue(),"Private saved workout");
      await title.fill("Unsubmitted changes");
      await workout.fill("Keep this workout edit");
      draft = {...draft,title:"Saved by the other tab",draft_revision:4};
      const savePlan=page.getByRole("button",{name:"Save plan",exact:true});
      uncertainSave=true;
      await savePlan.click();
      await page.getByRole("alert").getByText(/couldn’t confirm the save/).waitFor();
      assert.equal(await workout.inputValue(),"Keep this workout edit");
      uncertainSave=false;
      await savePlan.click();
      await page.getByRole("alert").getByText(/This draft changed or was approved/).waitFor();
      const [fresh]=await Promise.all([page.waitForEvent("popup"),page.getByRole("link",{name:"Open latest version in a new tab"}).click()]);
      await fresh.getByRole("heading",{name:"Edit runner draft"}).waitFor();
      assert.equal(await fresh.getByLabel("Plan name").inputValue(),"Saved by the other tab");
      assert.equal(await fresh.locator('input[name="revision"]').inputValue(),"4");
      assert.equal(await title.inputValue(),"Unsubmitted changes");
      assert.equal(await workout.inputValue(),"Keep this workout edit");
      assert.equal(rpcCount,2);
      await fresh.close();
      await page.goto(app+draftHref(plan.id));
      await page.getByRole("alert").getByText(/already been approved/).waitFor();
      assert.equal(await page.getByRole("link",{name:"View active plan"}).getAttribute("href"),path+"#plan-"+plan.id);
      await page.goto(app+draftHref(locked.id));
      await page.getByRole("alert").getByText(/awaiting delivery confirmation/).waitFor();
      assert.equal(await page.getByRole("link",{name:"View draft status"}).getAttribute("href"),path+"#plan-"+locked.id);
      assert.equal(await page.getByRole("heading",{name:"Edit runner draft"}).count(),0);
      failDraft=true;
      await page.goto(app+draftHref(draftId));
      const retry=page.getByRole("link",{name:"Try opening draft again"});
      await retry.waitFor();
      assert.equal(await page.getByRole("textbox",{name:"Plan name"}).count(),0);
      failDraft=false;
      await retry.click();
      await page.getByRole("heading",{name:"Edit runner draft"}).waitFor();
      await ctx.close();
      console.log(`PASS ${width}px: coach inbox regression and draft recovery after stale, approved, locked, and unavailable reads`);
    }
    const otherCoach = await pageFor(other);
    await otherCoach.page.goto(app + path);
    await otherCoach.page.getByRole("heading", { name: "No active plans yet" }).waitFor();
    assert.equal(await otherCoach.page.getByText("Legs felt good", { exact: false }).count(), 0);
    await otherCoach.page.goto(app+draftHref(draftId));
    await otherCoach.page.getByRole("link",{name:"Back to runner drafts"}).waitFor();
    assert.equal(await otherCoach.page.getByRole("textbox",{name:"Plan name"}).count(),0);
    assert.doesNotMatch(await otherCoach.page.content(),/Private saved workout|Saved by the other tab/);
    await otherCoach.ctx.close();
    const runnerPage = await pageFor(runner);
    await runnerPage.page.goto(app + path);
    await runnerPage.page.waitForURL(url => url.pathname === "/dashboard");
    assert.equal(await runnerPage.page.locator("#check-ins").count(), 0);
    await runnerPage.ctx.close();
    assert.deepEqual(problems, []);
    console.log("PASS: missing reads don't show caught-up status; runner and other athlete cannot view this inbox");
  } catch (error) {
    console.error(serverLog);
    throw error;
  } finally {
    await browser?.close();
    child.kill();
    fixture.closeAllConnections();
    fixture.close();
  }
}
main().catch(error => { console.error(error, problems); process.exitCode = 1; });

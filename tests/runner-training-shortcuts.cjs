// Run against an isolated local Next build only (no real Supabase or outbound side effects).
const assert = require("node:assert/strict");
const http = require("node:http");
const { readFile } = require("node:fs/promises");
const { spawn } = require("node:child_process");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const app = "http://127.0.0.1:4782";
const db = "http://127.0.0.1:4781";
const path = "/training-plans";
const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const athlete = uuid(1), runner = uuid(2), other = uuid(3);
const plan = { id: uuid(10), title: "10K plan", duration_weeks: 4, support_days: 2, coach_notes: "" };
const second = { ...plan, id: uuid(11), title: "Race prep" };
const blank = { ...plan, id: uuid(12), title: "New plan" };
const session = (n, title, opts) => ({
  id: uuid(n), plan_id: plan.id, week_number: 1, day_of_week: 0, time_of_day: "AM",
  title, status: "planned", details: "Easy pace.", runner_note: "", actual_distance_km: null, actual_duration_minutes: null,
  actual_pace: "", coach_reply: "", ...opts,
});
let checks, patchCount = 0, problems = [], failLoad;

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
    if (table === "members") return json({ id: user, full_name: "Fixture", role: user === athlete ? "athlete" : "runner", bio: "" });
    if (table === "training_plans") {
      if (!q.has("runner_id")) return json([]);
      assert.equal(q.get("runner_id"), "eq." + user);
      assert.equal(q.get("status"), "eq.active");
      return json(user === runner ? [plan, second, blank] : []);
    }
    if (table === "training_plan_email_sends") {
      assert.equal(user, runner);
      return json([{plan_id:plan.id,week_number:1},{plan_id:plan.id,week_number:3},{plan_id:plan.id,week_number:4},{plan_id:second.id,week_number:1},{plan_id:second.id,week_number:2}]);
    }
    if (table === "training_plan_sessions") {
      assert.equal(user, runner);
      if (req.method === "PATCH") {
        const id = q.get("id").slice(3);
        assert.equal(id, uuid(23));
        let body = ""; for await (const chunk of req) body += chunk;
        const values = JSON.parse(body);
        assert.deepEqual(values, { status: "modified", runner_note: "Skipped the final rep.",
          actual_distance_km: 6.25, actual_duration_minutes: 30, actual_pace: "4:48/km" });
        if (++patchCount === 1) return json({ code: "FIXTURE", message: "Temporary failure" }, 400);
        Object.assign(checks.find(row => row.id === id), values);
        return json({ id });
      }
      assert.ok(q.get("plan_id")?.includes(plan.id));
      return failLoad ? json({ code: "FIXTURE", message: "Temporary read failure" }, 400) : json(checks);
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
        session(21,"Old recovery",{status:"missed",coach_reply:"Take it easy tomorrow.", runner_note:"Runner private note", actual_distance_km:17.25}),
        session(22,"Unshared secret",{week_number:2,coach_reply:"Private draft reply"}),
        session(23,"Shared tempo",{week_number:3,details:"Tempo – 2 × 8 min.\nCool down gently."}),
        session(26,"Evening walk",{week_number:3,time_of_day:"PM",status:"completed",details:"15 min relaxed."}),
        session(24,"Next long run",{week_number:4}),
        session(25,"Second plan strides",{plan_id:second.id}),
      ];
      patchCount = 0;
      const { ctx, page } = await pageFor(runner, width);
      await page.goto(app + path);
      const planBox = page.getByRole("heading", {name:"10K plan", exact:true}).locator("xpath=../..");
      const raceBox = page.getByRole("heading", {name:"Race prep", exact:true}).locator("xpath=../..");
      const blankBox = page.getByRole("heading", {name:"New plan", exact:true}).locator("xpath=../..");
      const shortcut = planBox.getByRole("button",{name:"Go to next workout"});
      await shortcut.waitFor();
      const currentCheckIns = planBox.getByRole("region",{name:/Current week: Week 3/}).getByText("Check-ins: 1 of 2",{exact:true});
      await currentCheckIns.waitFor();
      await raceBox.getByText("Check-ins: 0 of 1",{exact:true}).waitFor();
      assert.equal(await blankBox.getByText(/Check-ins:/).count(),0);
      await blankBox.getByText("No approved weeks yet.",{exact:false}).waitFor();
      assert.equal(await blankBox.getByRole("button",{name:"Go to next workout"}).count(),0);
      assert.equal(await raceBox.getByRole("button",{name:"Go to next workout"}).count(),1);
      assert.equal((await page.content()).includes("Unshared secret"), false);
      assert.equal((await page.content()).includes("Private draft reply"), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

      assert.equal(await blankBox.getByRole("link",{name:/Download week/}).count(),0);
      async function downloadWeek(box, number, filename) {
        const [file] = await Promise.all([page.waitForEvent("download"),
          box.getByRole("link",{name:`Download week ${number} for offline use`,exact:true}).click()]);
        assert.equal(file.suggestedFilename(),filename);
        return readFile(await file.path(),"utf8");
      }
      const tempo = await downloadWeek(planBox,3,"reppd-10k-plan-week-3.txt");
      assert.equal(tempo,"10K plan · Week 3\n\nMonday AM: Shared tempo\nTempo – 2 × 8 min.\nCool down gently.\n\nMonday PM: Evening walk\n15 min relaxed.\n");
      const race = await downloadWeek(raceBox,1,"reppd-race-prep-week-1.txt");
      assert.match(race,/Second plan strides/);
      assert.doesNotMatch(race,/Old recovery|Shared tempo|Unshared secret/);
      await raceBox.getByText("Other approved weeks (1)",{exact:true}).click();
      await raceBox.locator("summary").filter({hasText:/^Week 2/}).click();
      await raceBox.getByText("No workouts this week.",{exact:true}).waitFor();
      assert.equal(await raceBox.getByRole("link",{name:/Download week 2/}).count(),0);
      assert.doesNotMatch(await raceBox.locator("summary").filter({hasText:/^Week 2/}).innerText(),/Check-ins:/);
      await planBox.getByText("Other approved weeks (2)",{exact:true}).click();
      const earlierWeek = planBox.locator("summary").filter({hasText:/^Week 1/});
      assert.match(await earlierWeek.innerText(),/Check-ins: 1 of 1/);
      await earlierWeek.click();
      const oldFile = await downloadWeek(planBox,1,"reppd-10k-plan-week-1.txt");
      assert.match(oldFile,/Old recovery/);
      assert.doesNotMatch(oldFile,/Take it easy|Runner private note|17\.25|Private draft reply|Unshared secret/);
      assert.equal(await planBox.getByRole("link",{name:/Download week 2/}).count(),0);
      await planBox.getByText("Coach replies (1)",{exact:true}).click();
      await planBox.getByText("Take it easy tomorrow.",{exact:true}).waitFor();
      await planBox.getByRole("button",{name:"Open workout: Old recovery"}).click();
      const old = page.locator("#workout-"+plan.id+"-"+uuid(21));
      assert.equal(await old.getAttribute("open"),"");
      assert.match(await page.evaluate(()=>document.activeElement.textContent),/Old recovery/);
      await shortcut.click();
      const focus = page.locator("#workout-"+plan.id+"-"+uuid(23));
      const name = () => page.evaluate(()=>document.activeElement.textContent);
      assert.equal(await focus.getAttribute("open"),"");
      assert.match(await name(),/Shared tempo/);
      const note = focus.getByRole("textbox",{name:"Note for your coach"});
      await focus.getByLabel("What happened?").selectOption("modified");
      await note.fill("Skipped the final rep.");
      await focus.getByLabel("Distance (km)").fill("6.25");
      await focus.getByLabel("Duration (minutes)").fill("30");
      await focus.getByLabel("Average pace").fill("4:48/km");
      const save=focus.getByRole("button",{name:"Save workout check-in"});
      await save.click();
      await focus.getByRole("alert").getByText(/Your entries are still here/).waitFor();
      await currentCheckIns.waitFor();
      assert.equal(await note.inputValue(),"Skipped the final rep.");
      assert.equal(await focus.getByLabel("What happened?").inputValue(),"modified");
      assert.equal(await focus.getByLabel("Distance (km)").inputValue(),"6.25");
      await save.click();
      await focus.getByRole("status").getByText(/Workout check-in saved/).waitFor();
      await planBox.getByRole("region",{name:"Week 3",exact:true}).getByText("Check-ins: 2 of 2",{exact:true}).waitFor();
      await raceBox.getByText("Check-ins: 0 of 1",{exact:true}).waitFor();
      assert.equal(await focus.getAttribute("open"),"");
      assert.equal(patchCount,2);
      await planBox.getByText(/Next long run · Week 4/).waitFor();
      await shortcut.click();
      assert.match(await name(),/Next long run/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if(width===390) {
        failLoad=true;
        await page.reload();
        await page.getByRole("alert").getByText("Your training plans could not be loaded.",{exact:false}).waitFor();
        assert.equal(await page.getByText("No approved weeks yet.",{exact:false}).count(),0);
        failLoad=false;
      }
      await ctx.close();
      console.log(`PASS ${width}px: scoped next workout, old reply jump, failed save retains input and check-in count, success updates count and advances shortcut; plain-text downloads scoped to approved weeks`);
    }
    const different = await pageFor(other);
    await different.page.goto(app + path);
    await different.page.getByRole("heading",{name:"No training plan yet",exact:true}).waitFor();
    assert.equal((await different.page.content()).includes("Shared tempo"),false);
    assert.equal(await different.page.getByRole("link",{name:/Download week/}).count(),0);
    assert.equal(await different.page.getByText(/Check-ins:/).count(),0);
    await different.ctx.close();
    const guest = await pageFor();
    await guest.page.goto(app + path);
    await guest.page.waitForURL(url => url.pathname === "/login");
    assert.equal(await guest.page.getByRole("link",{name:/Download week/}).count(),0);
    await guest.ctx.close();
    assert.deepEqual(problems, []);
    console.log("PASS: unavailable reads, unshared weeks omitted from HTML/data, and other runner sees no private plans");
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

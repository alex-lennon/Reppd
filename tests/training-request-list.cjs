// Local-only request listing and recovery, with a fake Supabase.
const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const app = "http://127.0.0.1:4782";
const db = "http://127.0.0.1:4781";
const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const coach = uuid(1), runner = uuid(2), other = uuid(3);
const makeRow = (id, title, status) => ({
  id: uuid(id), runner_id: runner, runner_name: "Runner Fixture", athlete_name: "Coach Fixture",
  offer_name: title, duration_weeks: 4, price_pence: 2400, runner_note: "", status,
});
const old = makeRow(100, "Long-waiting request", "pending");
const accepted = makeRow(102, "Accepted request", "accepted");
const racing = makeRow(103, "Recently answered", "declined");
const history = [accepted, racing, ...Array.from({ length: 58 }, (_, i) => makeRow(110 + i, "History " + (i + 1), "cancelled"))];
const problems = [];
let failed = new Set();
let requestReads = 0;

function signedIn(id) {
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id, aud: "authenticated", role: "authenticated", email: "fixture@example.invalid", app_metadata: {}, user_metadata: {} };
  const access_token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: id, exp, role: "authenticated" })}.fixture`;
  return { name: "sb-127-auth-token", value: "base64-" + encode({ access_token, refresh_token: "fixture", expires_at: exp, token_type: "bearer", user }), url: app };
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, db);
  const json = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  try {
    if (url.pathname.endsWith("/jwks.json")) return json({ keys: [] });
    const user = JSON.parse(Buffer.from(req.headers.authorization.split(".")[1], "base64url")).sub;
    if (url.pathname === "/auth/v1/user") return json({ id: user, aud: "authenticated", role: "authenticated" });
    assert.equal(req.method, "GET");
    if (url.pathname === "/rest/v1/members") return json({ id: user, full_name: "Fixture", role: user === coach ? "athlete" : "runner" });
    if (url.pathname !== "/rest/v1/training_plan_requests") return json([]);
    requestReads++;
    const q = url.searchParams;
    assert.equal(q.get(user === coach ? "athlete_id" : "runner_id"), "eq." + user);
    const status = q.get("status");
    assert.match(status, /^(eq|neq)\.pending$/);
    assert.equal(q.get("limit"), "50");
    if (user === other) return json([]);
    if (failed.has(status)) return json({ code: "FIXTURE", message: "Temporary failure" }, 400);
    // Two adjacent snapshots can see both states during the same transition.
    return json(status === "eq.pending" ? [old, { ...racing, status: "pending" }] : history.slice(0, Number(q.get("limit"))));
  } catch (error) {
    problems.push(error);
    return json({ message: "Fixture assertion failed" }, 500);
  }
});
(async () => {
  await new Promise(resolve => server.listen(4781, "127.0.0.1", resolve));
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "4782"], {
    env: { ...process.env, REPPD_ACCOUNTS_ENABLED: "true", NEXT_PUBLIC_SUPABASE_URL: db,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-publishable", REPPD_SITE_URL: app, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: "inherit",
  });
  let browser;
  try {
    for (let i = 0; i < 50; i++) {
      if (await fetch(app + "/robots.txt").then(() => true, () => false)) break;
      if (i === 49 || child.exitCode !== null) throw new Error("Next did not start");
      await new Promise(r => setTimeout(r, 200));
    }
    browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
    for (const width of [390, 1440]) {
      for (const [user, path] of [[runner, "/training-plans"], [coach, "/dashboard/athlete/plans"]]) {
        const ctx = await browser.newContext({ viewport: { width, height: 850 } });
        await ctx.route("**/*", route => route.request().url().startsWith(app + "/") ? route.continue() : route.abort());
        await ctx.addCookies([signedIn(user)]);
        const page = await ctx.newPage();
        page.on("pageerror", error => problems.push(error));
        page.setDefaultTimeout(10000);
        const panel = page.getByRole("region", { name: "Training requests", exact: true });
        const reload = panel.getByRole("button", { name: "Reload training requests" });
        failed = new Set(["eq.pending"]);
        await page.goto(app + path + "#training-requests");
        await panel.getByRole("alert").filter({ hasText: "Some training requests" }).waitFor();
        await panel.getByRole("heading", { name: "Accepted request", exact: true }).waitFor();
        assert.equal(await panel.getByRole("heading", { name: "Long-waiting request", exact: true }).count(), 0);
        const before = requestReads;
        await reload.click();
        await reload.waitFor();
        await panel.getByRole("alert").waitFor();
        assert.ok(requestReads > before, "retry should refetch even while the outage persists");
        failed.clear();
        await reload.click();
        await panel.getByRole("heading", { name: "Long-waiting request", exact: true }).waitFor();
        assert.equal(await panel.getByRole("heading", { level: 3 }).first().textContent(), "Long-waiting request");
        const race = panel.getByRole("article").filter({ hasText: "Recently answered" });
        assert.equal(await race.count(), 1);
        await race.getByText("Declined", { exact: true }).waitFor();
        assert.equal(await panel.getByRole("alert").count(), 0);
        assert.equal(await panel.getByRole("button", { name: user === runner ? "Cancel request" : "Accept", exact: true }).count(), 1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

        failed = new Set(["eq.pending", "neq.pending"]);
        const target = user === coach ? path + `?request=${accepted.id}#plan-builder` : path;
        await page.goto(app + target);
        await panel.getByRole("alert").filter({ hasText: /^Training requests couldn’t be loaded/ }).waitFor();
        assert.equal(await panel.getByRole("article").count(), 0);
        assert.equal(await page.getByText("This training request could not be opened.", { exact: true }).count(), 0);
        failed.clear();
        await reload.click();
        await panel.getByRole("heading", { name: "Accepted request", exact: true }).waitFor();
        if (user === coach) {
          assert.equal(new URL(page.url()).searchParams.get("request"), accepted.id);
          await page.locator("#plan-builder").waitFor();
        }
        await ctx.close();
      }
      console.log(`PASS ${width}px: pending before history, partial reads, repeated recovery and old request selection`);
    }
    const otherPage = await browser.newPage();
    await otherPage.context().addCookies([signedIn(other)]);
    await otherPage.goto(app + "/training-plans");
    await otherPage.getByRole("heading", { name: "Training plans", exact: true }).waitFor();
    assert.equal(await otherPage.getByRole("region", { name: "Training requests", exact: true }).count(), 0);
    assert.equal(await otherPage.getByText("Long-waiting request", { exact: true }).count(), 0);
    assert.deepEqual(problems, []);
    console.log("PASS: runner and coach query scopes; another runner sees no request data");
  } finally {
    if (browser) await browser.close();
    child.kill();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

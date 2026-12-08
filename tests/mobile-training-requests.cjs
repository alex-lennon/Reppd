// Run after npm run build with the loopback env documented below.
const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");

const runner = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const athlete = "20000000-0000-4000-8000-000000000001";
const requestId = "30000000-0000-4000-8000-000000000001";
const users = { runner, other, athlete };
let row = null;
let shouldFailPatch = false;
const mocked = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const json = (status, value) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  };
  const bearer = req.headers.authorization?.replace(/^Bearer /, "");
  const body = async () => {
    let input = "";
    for await (const part of req) input += part;
    return JSON.parse(input);
  };
  const eq = (name, value) => url.searchParams.get(name) === `eq.${value}`;
  if (url.pathname === "/auth/v1/user") {
    return users[bearer]
      ? json(200, { id: users[bearer], aud: "authenticated", role: "authenticated" })
      : json(401, { message: "Invalid token" });
  }
  if (url.pathname === "/rest/v1/members") {
    const id = Object.values(users).find(x => eq("id", x));
    if (bearer !== "fixture-server" || !id) return json(400, { message: "unscoped member query" });
    return json(200, [{ role: id === athlete ? "athlete" : "runner", full_name: "Fixture Runner" }]);
  }
  if (url.pathname === "/rest/v1/athlete_profiles") {
    return json(200, eq("status", "approved") ? [{
      athlete_id: athlete, slug: "fixture-coach", display_name: "Fixture Coach",
      bio: "", events: [], gallery_paths: [],
    }] : []);
  }
  if (url.pathname === "/rest/v1/session_types" || url.pathname === "/rest/v1/training_plan_products") {
    return json(200, []);
  }
  if (url.pathname === "/rest/v1/training_plan_offers") {
    return json(200, eq("athlete_id", athlete) ? [{ monthly_price_pence: 5000 }] : []);
  }
  if (url.pathname === "/rest/v1/training_plan_requests" && bearer === "fixture-server") {
    if (req.method === "POST") {
      const payload = await body();
      if (row?.status === "pending") return json(409, { code: "23505", message: "duplicate pending" });
      row = { ...payload, id: requestId, status: "pending" };
      return json(201, []);
    }
    if (req.method === "PATCH") {
      const payload = await body();
      if (shouldFailPatch) return json(503, { code: "FAKE", message: "temporary failure" });
      if (!row || !eq("id", row.id) || !eq("runner_id", row.runner_id) || !eq("status", "pending") || row.status !== "pending") return json(200, []);
      row.status = payload.status;
      return json(200, [{ id: row.id }]);
    }
  }
  return json(404, { message: "fixture: no route for request" });
});

function start(port, enabled) {
  return spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, REPPD_ACCOUNTS_ENABLED: "true", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:4789",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture-public", SUPABASE_SECRET_KEY: "fixture-server",
      NEXT_TELEMETRY_DISABLED: "1", REPPD_MOBILE_TRAINING_REQUESTS: enabled ? "true" : "false" },
    stdio: "inherit",
  });
}
async function post(port, token, body) {
  const target = `http://127.0.0.1:${port}/api/mobile/training-requests`;
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  for (let tries = 0; tries < 30; tries++) {
    try {
      response = await fetch(target, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
      break;
    } catch (error) {
      if (tries === 29) throw error;
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  }
  assert.match(response.headers.get("cache-control") ?? "", /(?:^|,\s*)no-store(?:,|$)/);
  return { status: response.status, payload: await response.json() };
}
(async () => {
  await new Promise(resolve => mocked.listen(4789, "127.0.0.1", resolve));
  const servers = [start(4790, true), start(4791, false)];
  try {
    const create = { action: "create", slug: "fixture-coach", key: "monthly", name: "Monthly coaching", note: "  Training for a 10K  ", pence: 5000, weeks: null };
    const send = (token, input) => post(4790, token, input);
    const cancel = { action: "cancel", id: requestId };
    assert.equal((await post(4791, "runner", create)).payload.code, "WEB_ONLY");
    assert.equal((await send("", create)).status, 401);
    assert.equal((await send("invalid", create)).status, 401);
    assert.equal((await send("athlete", create)).status, 403);
    assert.equal((await send("runner", { ...create, note: "a".repeat(501) })).status, 400);
    assert.equal((await send("runner", { ...create, pence: 4000 })).status, 409);
    assert.equal((await send("runner", { ...create, slug: "missing" })).status, 404);
    assert.equal(row, null);
    assert.equal((await send("runner", { ...create, runner_id: other, athlete_id: other })).status, 201);
    assert.equal(row.runner_id, runner);
    assert.equal(row.athlete_id, athlete);
    assert.equal(row.price_pence, 5000);
    assert.equal(row.runner_note, "Training for a 10K");
    assert.equal((await send("runner", create)).payload.alreadyPending, true);
    assert.equal((await send("other", cancel)).status, 409);
    assert.equal((await send("athlete", cancel)).status, 403);
    assert.equal(row.status, "pending");
    shouldFailPatch = true;
    assert.equal((await send("runner", cancel)).status, 409);
    assert.equal(row.status, "pending");
    shouldFailPatch = false;
    row.status = "accepted";
    assert.equal((await send("runner", cancel)).status, 409);
    assert.equal(row.status, "accepted");
    row.status = "pending";
    assert.equal((await send("runner", cancel)).payload.status, "cancelled");
    assert.equal(row.status, "cancelled");
    assert.equal((await send("runner", cancel)).status, 409);
    console.log("Passed: default off, sign-in and role, offer review, duplicate, runner ownership, cancellation and stale states.");
  } finally {
    servers.forEach(child => child.kill());
    mocked.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

import { test } from "node:test";
import assert from "node:assert/strict";

const base = process.env.REPPD_SMOKE_URL || "https://www.reppd.xyz";

test("public production smoke routes", { skip: process.env.RUN_LIVE_SMOKE !== "1" }, async () => {
  for (const path of ["/", "/athletes", "/privacy", "/terms", "/safety", "/robots.txt", "/sitemap.xml"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
  }
  const health = await fetch(base + "/api/health");
  assert.equal(health.status, 401, "/api/health without secret");
  const robots = await (await fetch(base + "/robots.txt")).text();
  assert.match(robots, /Disallow: \//);
  const terms = await (await fetch(base + "/terms")).text();
  assert.match(terms, /50% refund/);
});

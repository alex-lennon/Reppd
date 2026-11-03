import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node runs this source directly with type stripping.
import { summariseTranscript } from "../lib/ai-summary.ts";

test("AI summary requests non-persistent plain-text notes", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = "test-key";
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ status: "completed", output: [
      { type: "reasoning", summary: [] },
      { type: "message", content: [{ type: "output_text", text: "Key topics\n- Pacing" }] },
    ] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    assert.equal(await summariseTranscript("We discussed pacing."), "Key topics\n- Pacing");
    assert.equal(requestBody?.store, false);
    assert.equal(requestBody?.model, "gpt-5-mini");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

test("AI summary failures are surfaced for retry handling", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = "test-key";
  globalThis.fetch = async () => new Response("provider failure", { status: 503 });
  try {
    await assert.rejects(() => summariseTranscript("We discussed pacing."), /AI summary generation failed/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

for (const [label, responseBody, expectedError] of [
  ["empty output", { status: "completed", output: [] }, /AI summary was empty/],
  ["refusal", { status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "Cannot summarize" }] }] }, /AI summary was empty/],
  ["incomplete output", { status: "incomplete", output: [{ type: "message", content: [{ type: "output_text", text: "Partial notes" }] }] }, /did not complete/],
] as const) {
  test(`AI summary rejects ${label} instead of saving misleading notes`, async () => {
    const previousKey = process.env.OPENAI_API_KEY;
    const previousFetch = globalThis.fetch;
    process.env.OPENAI_API_KEY = "test-key";
    globalThis.fetch = async () => Response.json(responseBody);
    try {
      await assert.rejects(() => summariseTranscript("We discussed pacing."), expectedError);
    } finally {
      globalThis.fetch = previousFetch;
      if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previousKey;
    }
  });
}

test("AI summary combines text from multiple output messages", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = "test-key";
  globalThis.fetch = async () => Response.json({ status: "completed", output: [
    { type: "message", content: [{ type: "output_text", text: " Topics: pacing. " }] },
    { type: "message", content: [{ type: "output_text", text: "Actions: one recovery run." }] },
  ] });
  try {
    assert.equal(await summariseTranscript("We discussed pacing."), "Topics: pacing.\n\nActions: one recovery run.");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

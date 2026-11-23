type ResponsesPayload = {
  status?: string;
  output_text?: unknown;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: unknown }>;
  }>;
};

function responseText(data: ResponsesPayload) {
  if (data.status && data.status !== "completed") {
    throw new Error(`AI response ended with status ${data.status}.`);
  }
  const shortcut = typeof data.output_text === "string" ? data.output_text.trim() : "";
  if (shortcut) return shortcut;
  return (data.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text" && typeof part.text === "string")
    .map((part) => (part.text as string).trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

export async function summariseTranscript(transcript: string) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("AI summaries are not configured yet.");
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_SUMMARY_MODEL || "gpt-5-mini",
      store: false,
      instructions:
        "Create concise, factual meeting notes for a running coaching conversation. Include key topics, agreed actions and useful follow-ups. Do not invent advice or personal details. Return plain text with headings.",
      input: transcript,
    }),
  });
  if (!response.ok) {
    console.error("[ai-summary] OpenAI request failed", { status: response.status });
    throw new Error(`AI summary generation failed (HTTP ${response.status}).`);
  }
  const data = (await response.json()) as ResponsesPayload;
  const notes = responseText(data);
  if (!notes) throw new Error("AI summary response contained no text.");
  return notes;
}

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
    throw new Error(`AI summary generation failed (OpenAI HTTP ${response.status}).`);
  }
  const data = (await response.json()) as {
    status?: string;
    output?: { type?: string; content?: { type?: string; text?: string }[] }[];
  };
  if (data.status && data.status !== "completed") {
    throw new Error("AI summary generation did not complete.");
  }
  // output_text is an SDK helper; raw HTTP responses contain output messages.
  const notes = (Array.isArray(data.output) ? data.output : [])
    .filter((item) => item.type === "message")
    .flatMap((item) => Array.isArray(item.content) ? item.content : [])
    .filter((item) => item.type === "output_text" && typeof item.text === "string")
    .map((item) => item.text!.trim())
    .filter(Boolean)
    .join("\n\n");
  if (!notes) throw new Error("AI summary was empty.");
  return notes;
}

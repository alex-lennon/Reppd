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
  if (!response.ok) throw new Error("AI summary generation failed.");
  const data = (await response.json()) as { output_text?: string };
  if (!data.output_text) throw new Error("AI summary was empty.");
  return data.output_text.trim();
}

import nextEnv from "@next/env";
// @ts-expect-error Node runs this source directly with type stripping.
import { summariseTranscript } from "../lib/ai-summary.ts";

nextEnv.loadEnvConfig(process.cwd(), true);

// Synthetic conversation only: no booking, database writes, or email delivery.
const transcript = [
  "Runner: My goal is to pace my next 5K more evenly. I start too fast.",
  "Athlete: Let's agree to start the first kilometre conservatively and review your splits afterward.",
  "Runner: Agreed. I will record each kilometre split and bring them to our next conversation.",
].join("\n");

if (!process.env.OPENAI_API_KEY?.trim()) {
  console.error("Add OPENAI_API_KEY to .env.local, then run npm run test:ai-summary:live again.");
  process.exitCode = 1;
} else {
  try {
    const notes = await summariseTranscript(transcript);
    console.log("AI summary generated successfully from a synthetic conversation:\n\n" + notes);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "AI summary test failed.");
    process.exitCode = 1;
  }
}

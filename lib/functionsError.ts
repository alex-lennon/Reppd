import { FunctionsHttpError } from '@supabase/supabase-js';

// Edge Functions return a JSON { error: "..." } body on failure, but
// FunctionsHttpError's own .message is always the generic "Edge Function
// returned a non-2xx status code" -- the useful text is in the response body.
export async function getFunctionErrorMessage(error: unknown, fallback: string): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    if (body?.error) return body.error;
  }
  return error instanceof Error ? error.message : fallback;
}

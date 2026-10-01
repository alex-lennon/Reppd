import { adminClient } from "@/lib/supabase/admin";

export async function consumeRateLimit(
  key: string,
  limit: number,
  window = "1 minute",
) {
  const { data, error } = await adminClient().rpc("consume_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window: window,
  });
  if (error) return false;
  return data === true;
}

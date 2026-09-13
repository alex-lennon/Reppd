import { createClient } from "@supabase/supabase-js";

// This client is server-only. Never import it from a client component or expose
// SUPABASE_SERVICE_ROLE_KEY through a NEXT_PUBLIC_ variable.
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Admin email is not configured.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

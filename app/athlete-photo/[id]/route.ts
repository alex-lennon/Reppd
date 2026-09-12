import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { publicClient } from "@/lib/athlete-data";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const client = accountsEnabled() ? await accountClient() : publicClient();
  if (!client) return new Response(null, { status: 404 });
  const { data } = await client
    .from("athlete_profiles")
    .select("photo_path")
    .eq("athlete_id", id)
    .maybeSingle();
  if (!data?.photo_path) return new Response(null, { status: 404 });
  const { data: photo, error } = await client.storage
    .from("athlete-photos")
    .download(data.photo_path);
  if (error || !photo) return new Response(null, { status: 404 });
  return new Response(photo, {
    headers: {
      "Content-Type": photo.type,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

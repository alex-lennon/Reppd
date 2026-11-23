import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { publicClient } from "@/lib/athlete-data";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; asset: string }> },
) {
  const { id, asset } = await params;
  const path = new URL(request.url).searchParams.get("path") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !path.startsWith(`${id}/`))
    return new Response(null, { status: 404 });
  const client = accountsEnabled() ? await accountClient() : publicClient();
  if (!client) return new Response(null, { status: 404 });

  let bucket: string;
  let allowed = false;
  if (asset === "photo") {
    const { data } = await client.from("athlete_profiles").select("gallery_paths").eq("athlete_id", id).maybeSingle();
    allowed = Boolean(data?.gallery_paths?.includes(path));
    bucket = "athlete-photos";
  } else if (asset === "video") {
    const { data } = await client.from("athlete_profiles").select("profile_video_path").eq("athlete_id", id).maybeSingle();
    allowed = data?.profile_video_path === path;
    bucket = "athlete-profile-videos";
  } else {
    return new Response(null, { status: 404 });
  }
  if (!allowed) return new Response(null, { status: 404 });
  const { data: file, error } = await client.storage.from(bucket).download(path);
  if (error || !file) return new Response(null, { status: 404 });

  const size = file.size;
  const headers = new Headers({
    "Content-Type": file.type || "application/octet-stream",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  });
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    let end = match[2] && match[1] ? Number(match[2]) : size - 1;
    if (start >= size || end < start) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    end = Math.min(end, size - 1);
    headers.set("Content-Length", String(end - start + 1));
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    return new Response(file.slice(start, end + 1), { status: 206, headers });
  }
  headers.set("Content-Length", String(size));
  return new Response(file, { headers });
}

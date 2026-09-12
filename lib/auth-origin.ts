import { headers } from "next/headers";
import { redirect } from "next/navigation";

export async function canonicalAuthPage(path: string) {
  const site = process.env.REPPD_SITE_URL;
  if (!site) return;
  const origin = new URL(site);
  const host = (await headers()).get("host");
  if (
    ["localhost", "127.0.0.1"].includes(origin.hostname) &&
    host !== origin.host &&
    (host === `localhost:${origin.port}` || host === `127.0.0.1:${origin.port}`)
  )
    redirect(new URL(path, origin).toString());
}

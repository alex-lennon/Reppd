import { notFound, redirect } from "next/navigation";
import { listAthletes, publicClient } from "@/lib/athlete-data";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { ukDate, type Slot } from "@/lib/booking";
import { BookingCalendar } from "@/components/booking-calendar";
export const dynamic = "force-dynamic";
export const metadata = { title: "Choose a time" };
export default async function Book({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ start?: string; offset?: string }>;
}) {
  const { id } = await params,
    q = await searchParams;
  const athlete = (await listAthletes()).find((a) =>
    a.consultations.some((s) => s.id === id),
  );
  if (!athlete) notFound();
  const session = athlete.consultations.find((s) => s.id === id)!;
  const initialDay =
    q.start && Number.isFinite(Date.parse(q.start))
      ? Math.max(
          0,
          Math.floor(
            (Date.parse(ukDate(q.start)) - Date.parse(ukDate(new Date()))) /
              86400000,
          ),
        )
      : 0;
  const offset = Math.min(
    49,
    Math.max(0, Math.floor((Number(q.offset) || initialDay) / 7) * 7),
  );
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + offset);
  const from = ukDate(start);
  const client = publicClient()!;
  const { data, error } = await client.rpc("available_slots", {
    p_session: id,
    p_from: from,
    p_days: 7,
  });
  if (error)
    throw new Error("The calendar could not be loaded. Please try again.");
  const account = accountsEnabled() ? await accountClient() : null;
  const user = account ? (await account.auth.getUser()).data.user : null;
  const { data: member } = user
    ? await account!
        .from("members")
        .select("full_name,date_of_birth")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null };
  if (user && (!member?.full_name?.trim() || !member.date_of_birth))
    redirect(`/complete-profile?next=${encodeURIComponent(`/book/${id}${q.start ? `?start=${encodeURIComponent(q.start)}` : ""}`)}`);
  return (
    <div className="page-wrap booking-page">
      <BookingCalendar
        key={from}
        slots={(data || []) as Slot[]}
        session={id}
        price={session.pricePence}
        signedIn={!!user}
        initialBirthDate={member?.date_of_birth || ""}
        initialStart={q.start || ""}
        from={from}
        offset={offset}
        title={session.title}
        minutes={session.minutes}
        athleteName={athlete.name}
        athleteImage={athlete.image}
        profileHref={`/${athlete.slug}`}
      />
    </div>
  );
}

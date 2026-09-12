import Link from "next/link";
import { notFound } from "next/navigation";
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
    56,
    Math.max(0, Math.floor((Number(q.offset) || initialDay) / 28) * 28),
  );
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + offset);
  const from = ukDate(start);
  const client = publicClient()!;
  const { data, error } = await client.rpc("available_slots", {
    p_session: id,
    p_from: from,
    p_days: 28,
  });
  if (error)
    throw new Error("The calendar could not be loaded. Please try again.");
  const account = accountsEnabled() ? await accountClient() : null;
  const user = account ? (await account.auth.getUser()).data.user : null;
  return (
    <div className="page-wrap booking-page">
      <Link className="text-link" href={`/athletes/${athlete.slug}`}>
        ← {athlete.name}
      </Link>
      <div className="eyebrow">YOUR NEXT CONVERSATION</div>
      <h1>Find your time.</h1>
      <p>
        {session.title} with {athlete.name} · {session.minutes} minutes
      </p>
      <nav className="calendar-nav" aria-label="Calendar dates">
        {offset > 0 && (
          <Link href={`/book/${id}?offset=${offset - 28}`}>
            ← Earlier dates
          </Link>
        )}
        {offset < 56 && (
          <Link href={`/book/${id}?offset=${offset + 28}`}>Later dates →</Link>
        )}
      </nav>
      <BookingCalendar
        key={from}
        slots={(data || []) as Slot[]}
        session={id}
        price={session.pricePence}
        signedIn={!!user}
        initialStart={q.start || ""}
        from={from}
      />
    </div>
  );
}

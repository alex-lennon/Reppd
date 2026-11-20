import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { BookingList } from "@/components/booking-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bookings" };

export default async function BookingsPage() {
  if (!accountsEnabled()) return <section className="app-page app-bookings-page"><div className="app-page-heading"><h1>Bookings</h1><p>Sign in to see your upcoming sessions, payment status and call links.</p></div><div className="app-panel app-actions"><Link className="app-button" href="/login?next=%2Fbookings">Log in</Link><Link className="app-button app-button-secondary" href="/signup?next=%2Fbookings">Create an account</Link></div></section>;
  const auth = await (await accountClient()).auth.getUser();
  if (auth.error || !auth.data.user) return <section className="app-page app-bookings-page"><div className="app-page-heading"><h1>Bookings</h1><p>Sign in to see your upcoming sessions, payment status and call links.</p></div><div className="app-panel app-actions"><Link className="app-button" href="/login?next=%2Fbookings">Log in</Link><Link className="app-button app-button-secondary" href="/signup?next=%2Fbookings">Create an account</Link></div></section>;
  const { profile } = await requireAccount();
  return <section className="app-page app-bookings-page">
    <div className="app-page-heading"><h1>Bookings</h1></div>
    <div className="app-panel app-booking-panel"><BookingList perspective={profile.role === "athlete" ? "all" : "runner"} /></div>
  </section>;
}

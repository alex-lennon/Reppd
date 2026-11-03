import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { BookingList } from "@/components/booking-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calls" };

export default async function CallsPage() {
  if (!accountsEnabled()) return <section className="app-page app-calls-page"><div className="app-page-heading"><h1>Calls</h1><p>Your upcoming video sessions.</p></div><div className="app-panel app-actions"><Link className="app-button" href="/login?next=%2Fcalls">Log in</Link><Link className="app-button app-button-secondary" href="/signup?next=%2Fcalls">Create an account</Link></div></section>;
  const auth = await (await accountClient()).auth.getUser();
  if (auth.error || !auth.data.user) return <section className="app-page app-calls-page"><div className="app-page-heading"><h1>Calls</h1><p>Your upcoming video sessions.</p></div><div className="app-panel"><p>Sign in to view your booked video sessions.</p><div className="app-actions"><Link className="app-button" href="/login?next=%2Fcalls">Log in</Link><Link className="app-button app-button-secondary" href="/signup?next=%2Fcalls">Create an account</Link></div></div></section>;
  const { profile } = await requireAccount();
  return <section className="app-page app-calls-page">
    <div className="app-page-heading"><h1>Calls</h1><p>Your upcoming video sessions.</p></div>
    <div className="app-panel app-booking-panel"><BookingList perspective={profile.role === "athlete" ? "athlete" : "runner"} callsOnly /></div>
  </section>;
}

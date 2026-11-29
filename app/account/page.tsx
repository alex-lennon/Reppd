import Link from "next/link";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { requireAccount } from "@/lib/account";
import { OwnerDashboardWeb } from "@/components/owner-dashboard-web";
import { money } from "@/lib/athletes";
import { GeneralFeedbackOption } from "@/components/general-feedback-option";
import { RunnerTrainingPlans } from "@/components/runner-training-plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account" };

function londonMonthStartTimestamp() {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const part = (parts: Intl.DateTimeFormatPart[], type: string) =>
    parts.find((item) => item.type === type)?.value ?? "0";
  const nowParts = formatter.formatToParts(new Date());
  const year = Number(part(nowParts, "year"));
  const month = Number(part(nowParts, "month"));
  const monthStartUtc = Date.UTC(year, month - 1, 1);
  const londonAtUtcMidnight = formatter.formatToParts(new Date(monthStartUtc));
  const offsetMinutes =
    Number(part(londonAtUtcMidnight, "hour")) * 60 +
    Number(part(londonAtUtcMidnight, "minute"));
  return monthStartUtc - offsetMinutes * 60_000;
}

export default async function AccountPage() {
  if (!accountsEnabled()) {
    return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">ACCOUNT</p><h1>Your REPPD, in one place.</h1><p>Sign in to keep track of your sessions and account.</p><div className="app-actions"><Link className="app-button" href="/login">Log in</Link><Link className="app-button" href="/signup">Create an account</Link></div></div></section>;
  }
  const auth = await (await accountClient()).auth.getUser();
  if (auth.error || !auth.data.user) {
    return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">ACCOUNT</p><h1>Your REPPD, in one place.</h1><p>Sign in to keep track of your sessions and account.</p><div className="app-actions"><Link className="app-button" href="/login?next=%2Faccount">Log in</Link><Link className="app-button" href="/signup?next=%2Faccount">Create an account</Link></div></div></section>;
  }

  const { client, user, profile } = await requireAccount();
  const [{ data: athlete }, { data: owner }, { data: paidBookings }] = await Promise.all([
    profile.role === "athlete"
      ? client.from("athlete_profiles").select("display_name,photo_path,updated_at").eq("athlete_id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    client.from("site_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
    profile.role === "athlete"
      ? client.from("bookings").select("price_pence,starts_at").eq("athlete_id", user.id).eq("payment_status", "paid")
      : Promise.resolve({ data: null }),
  ]);
  const { data: runnerPlans } = profile.role === "runner"
    ? await client.from("training_plans").select("id,title,duration_weeks,support_days,coach_notes").eq("runner_id",user.id).eq("status","active").order("created_at",{ascending:false})
    : { data: [] };
  const planIds = (runnerPlans ?? []).map((plan) => plan.id);
  const { data: runnerSessions } = planIds.length
    ? await client.from("training_plan_sessions").select("id,plan_id,week_number,day_of_week,time_of_day,title,details,status,runner_note,actual_distance_km,actual_duration_minutes,actual_pace,coach_reply").in("plan_id",planIds).order("week_number").order("day_of_week")
    : { data: [] };
  const { data: runnerApprovedWeeks } = planIds.length
    ? await client.from("training_plan_email_sends").select("plan_id,week_number").in("plan_id",planIds)
    : { data: [] };
  const allTimeEarnings = (paidBookings ?? []).reduce(
    (total, booking) => total + booking.price_pence - Math.round(booking.price_pence * 0.2),
    0,
  );
  const monthStart = londonMonthStartTimestamp();
  const thisMonthEarnings = (paidBookings ?? []).reduce(
    (total, booking) => Date.parse(booking.starts_at) >= monthStart
      ? total + booking.price_pence - Math.round(booking.price_pence * 0.2)
      : total,
    0,
  );

  if (owner) return <section className="app-page">
    <div className="app-page-heading"><p className="app-eyebrow">ACCOUNT</p><h1>Settings</h1><p>Manage REPPD and your account.</p></div>
    <OwnerDashboardWeb />
    <div className="app-panel"><p className="app-eyebrow">SIGNUP EMAILS</p><p>View athlete, buyer and pre-launch signup email addresses.</p><Link className="app-button app-button-secondary" href="/admin/emails">View signup email lists ↗</Link></div>
    <div className="app-panel app-owner-security-link"><p className="app-eyebrow">ACCOUNT SECURITY</p><p>Update your email, reset your password, or manage account access.</p><Link className="app-button app-button-secondary" href="/settings#account-security">Account security</Link></div>
    <Link className="app-button app-button-secondary" href="/admin/feedback">View REPPD feedback</Link>
    <GeneralFeedbackOption />
  </section>;

  return <section className="app-page">
    <div className="app-page-heading"><p className="app-eyebrow">ACCOUNT</p><h1>{profile.role === "athlete" ? "Your account" : profile.full_name || "Your account"}</h1>{profile.role !== "athlete" && <p>Manage your account and personal details.</p>}</div>
    {profile.role === "athlete" ? <>
      <div className="app-panel athlete-account-card">
      <Link className="athlete-account-profile" href="/dashboard/athlete/profile">
        {athlete?.photo_path
          ? <img src={`/athlete-photo/${user.id}?v=${encodeURIComponent(athlete.updated_at || "")}`} alt="" />
          : <span className="athlete-account-avatar" aria-hidden="true">{(athlete?.display_name || profile.full_name || "A").slice(0, 1).toUpperCase()}</span>}
        <span className="athlete-account-name">{athlete?.display_name || profile.full_name || "Your profile"}</span>
        <span className="athlete-account-edit"><span>Edit profile</span><span aria-hidden="true">✎</span></span>
      </Link>
      <div className="athlete-account-earnings">
        <span className="app-eyebrow">ATHLETE EARNINGS</span>
        <div className="athlete-account-earnings-grid">
          <div><span>ALL TIME</span><strong>{money(allTimeEarnings)}</strong></div>
          <div><span>THIS MONTH</span><strong>{money(thisMonthEarnings)}</strong></div>
        </div>
        <small>After REPPD’s 20% platform fee.</small>
      </div>
      </div>
      <Link className="app-button app-button-secondary athlete-account-setup" href="/settings">Athlete setup</Link>
    </> : <div className="app-panel">
      {owner && <><p className="app-eyebrow">OWNER TOOLS</p><Link className="app-button" href="/admin">Manage REPPD ↗</Link></>}
      <p>{user.email}</p>
      <Link className="app-button" href="/settings">Settings</Link>
    </div>}
    {profile.role === "runner" && <RunnerTrainingPlans plans={runnerPlans ?? []} sessions={runnerSessions ?? []} approvedWeeks={runnerApprovedWeeks ?? []} />}
    <GeneralFeedbackOption />
  </section>;
}

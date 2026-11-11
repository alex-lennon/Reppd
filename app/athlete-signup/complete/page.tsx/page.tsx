import Link from "next/link";
import { redirect } from "next/navigation";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";

export const metadata = { title: "Athlete signup complete" };

export default async function AthleteSignupComplete() {
  if (!accountsEnabled()) redirect("/login");
  const client = await accountClient();
  const { data } = await client.auth.getClaims();
  if (!data?.claims) redirect("/login");

  return (
    <section className="app-page">
      <div className="app-panel">
        <p className="app-eyebrow">ATHLETE SIGNUP</p>
        <h1>Your account is ready.</h1>
        <p>
          Your password is set. Once REPPD has approved athlete access for your
          account, you can continue with your athlete profile, sessions and
          availability.
        </p>
        <div className="app-actions">
          <Link className="app-button" href="/account">
            Continue to your account
          </Link>
        </div>
      </div>
    </section>
  );
}

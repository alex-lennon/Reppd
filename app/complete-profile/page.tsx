import { redirect } from "next/navigation";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { CompleteProfileForm } from "@/components/complete-profile-form";
import { requireAccount } from "@/lib/account";
import { safeReturn } from "@/lib/booking";

export const metadata = { title: "Finish setting up your account", referrer: "no-referrer" as const };

export default async function CompleteProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeReturn((await searchParams).next || "/");
  const { client, user } = await requireAccount();
  const { data: member, error } = await client
    .from("members")
    .select("full_name,date_of_birth")
    .eq("id", user.id)
    .maybeSingle();
  if (error || !member) throw new Error("Your account could not be loaded. Please try again.");
  if (member.full_name?.trim() && member.date_of_birth) redirect(next);

  return (
    <div className="auth-page">
      <section className="auth-content">
        <div className="auth-form-wrap">
          <Link href="/" className="auth-wordmark" aria-label="REPPD home"><BrandLogo className="logo-wordmark" /></Link>
          <h1>One last step.</h1>
          <p>Tell us your name and date of birth to finish setting up your account.</p>
          <CompleteProfileForm next={next} fullName={member.full_name || ""} birthDate={member.date_of_birth} />
        </div>
      </section>
    </div>
  );
}

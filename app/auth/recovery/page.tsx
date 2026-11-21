import Link from "next/link";
import { redirect } from "next/navigation";
import { continuePasswordRecovery } from "@/app/auth/actions";

export const metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ConfirmPasswordRecovery({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const confirmationUrl = params.confirmation_url;
  if (
    typeof confirmationUrl !== "string" ||
    confirmationUrl.length > 4096 ||
    params.type !== "recovery"
  )
    redirect("/forgot-password?reset=failed");

  return (
    <main className="auth-page password-page">
      <section className="password-content">
        <Link href="/login" className="auth-back">
          ← Back to login
        </Link>
        <div className="auth-form-wrap password-form-wrap">
          <h1>Reset your password.</h1>
          <p>Continue to choose a new password for your REPPD account.</p>
          <form action={continuePasswordRecovery}>
            <input
              type="hidden"
              name="confirmation_url"
              value={confirmationUrl}
            />
            <button className="button dark auth-submit">
              Continue to reset password
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

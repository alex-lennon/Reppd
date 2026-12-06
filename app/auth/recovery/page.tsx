import { cookies } from "next/headers";
import { safeReturn } from "@/lib/booking";
import { passwordRecoveryReturnCookie } from "@/lib/password-recovery-return";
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
  const tokenHash = params.token_hash;
  const redirectTo = params.redirect_to;
  if (
    typeof tokenHash !== "string" ||
    !/^[A-Za-z0-9_-]{20,512}$/.test(tokenHash) ||
    typeof redirectTo !== "string" ||
    redirectTo.length > 2048 ||
    params.type !== "recovery"
  )
    redirect("/forgot-password?reset=failed");

  const next = safeReturn((await cookies()).get(passwordRecoveryReturnCookie)?.value);
  return (
    <main className="auth-page password-page">
      <section className="password-content">
        <Link href={`/login?${new URLSearchParams({ next })}`} className="auth-back">
          ← Back to login
        </Link>
        <div className="auth-form-wrap password-form-wrap">
          <h1>Reset your password.</h1>
          <p>Continue to choose a new password for your REPPD account.</p>
          <form action={continuePasswordRecovery}>
            <input
              type="hidden"
              name="token_hash"
              value={tokenHash}
            />
            <input type="hidden" name="redirect_to" value={redirectTo} />
            <button className="button dark auth-submit">
              Continue to reset password
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

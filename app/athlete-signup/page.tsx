import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";

export const metadata = { title: "Finish your athlete signup" };

export default async function AthleteSignup({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const { invite } = await searchParams;
  if (!accountsEnabled())
    return <PasswordForm mode="invite" enabled={false} />;

  const client = await accountClient();
  const { data } = await client.auth.getClaims();
  if (!data?.claims && invite !== "failed")
    redirect("/login?invitation=expired");

  return (
    <PasswordForm
      mode="invite"
      enabled={!!data?.claims}
      inviteFailed={invite === "failed"}
    />
  );
}

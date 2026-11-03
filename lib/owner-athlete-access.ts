import "server-only";
import { adminClient } from "@/lib/supabase/admin";

export type OwnerAccountMatch = {
  id: string;
  email: string;
  name: string;
  role: "runner" | "athlete";
};

export function normalizeOwnerEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidOwnerEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function findOwnerAccountByEmail(email: string) {
  const client = adminClient();
  for (let page = 1; ; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Account search is temporarily unavailable.");
    const match = data.users.find((account) => account.email?.toLowerCase() === email);
    if (match) {
      const { data: member, error: memberError } = await client
        .from("members")
        .select("full_name,role")
        .eq("id", match.id)
        .maybeSingle();
      if (memberError) throw new Error("Account details could not be loaded.");
      if (!member || (member.role !== "runner" && member.role !== "athlete")) return null;
      return {
        id: match.id,
        email: match.email ?? email,
        name: member.full_name || String(match.user_metadata?.full_name || "Unnamed account"),
        role: member.role,
      } satisfies OwnerAccountMatch;
    }
    if (data.users.length < 1000) return null;
  }
}

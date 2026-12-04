const reservedRootSlugs = new Set([
  "account",
  "admin",
  "api",
  "athletes",
  "auth",
  "book",
  "bookings",
  "calls",
  "dashboard",
  "forgotpassword",
  "login",
  "logout",
  "prelaunch",
  "privacy",
  "safety",
  "signup",
  "settings",
  "support",
  "terms",
  "updatespassword",
  "athletesignup",
  "athleteinvite",
]);

export function profileSlugFromName(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 80);
}

export function uniqueProfileSlug(name: string, taken: Set<string>) {
  const normalized = profileSlugFromName(name);
  if (!normalized) return "";
  const base = normalized.length === 1 ? `${normalized}02` : normalized;
  let candidate = base;
  let suffix = 2;
  while (taken.has(candidate) || reservedRootSlugs.has(candidate)) {
    const ending = String(suffix++);
    candidate = `${base.slice(0, 80 - ending.length)}${ending}`;
  }
  return candidate;
}

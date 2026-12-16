export type Slot = { starts_at: string; ends_at: string };
export function ukDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}
export function ukTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
export function ukLabel(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}
export function safeReturn(value: unknown) {
  if (typeof value !== "string") return "/";
  if (["/", "/account", "/bookings", "/calls", "/settings", "/training-plans"].includes(value)) return value;
  // Keep a specific public offer through login and profile completion, without allowing arbitrary redirects.
  const offerPath = /^\/[a-z0-9][a-z0-9-]{0,79}\/training\?offer=(?:monthly|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})/i;
  if (value.match(offerPath)?.[0] === value) return value;
  // The invitation token must survive login, but the destination stays internal and exact.
  if (value.match(/^\/athlete-invite\/[a-f0-9]{64}/)?.[0] === value) return value;
  return /^\/book\/[0-9a-f-]{36}(\?start=[A-Za-z0-9%:.+-]+)?$/.test(value)
    ? value
    : "/";
}

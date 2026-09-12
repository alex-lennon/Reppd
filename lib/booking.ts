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
  return typeof value === "string" &&
    /^\/book\/[0-9a-f-]{36}(\?start=[A-Za-z0-9%:.+-]+)?$/.test(value)
    ? value
    : "/dashboard";
}

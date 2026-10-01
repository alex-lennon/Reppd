import { adminClient } from "@/lib/supabase/admin";

export async function recordAuditEvent(input: {
  eventType: string;
  actorId?: string | null;
  bookingId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const { error } = await adminClient().from("audit_events").insert({
    event_type: input.eventType,
    actor_id: input.actorId || null,
    booking_id: input.bookingId || null,
    metadata: input.metadata || {},
  });
  if (error) throw error;
}

import Link from "next/link";

export function ManageBookingLink({ bookingId }: { bookingId: string }) {
  return <Link className="manage-booking-link" href={`/bookings/${bookingId}/manage`}>Manage booking →</Link>;
}

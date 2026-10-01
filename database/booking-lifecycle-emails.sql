alter table public.bookings
  add column if not exists cancellation_email_sent_at timestamptz,
  add column if not exists expiration_email_sent_at timestamptz,
  add column if not exists payment_issue_email_sent_at timestamptz,
  add column if not exists refund_email_sent_at timestamptz;

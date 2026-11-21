# Supabase Auth email templates

These files mirror the live templates in the `REPPD Website` Supabase project (`vimkqydfggdagwriwrkl`). Supabase Auth templates are configured in the dashboard, so changing these files alone does not update production.

- `confirmation.html`: confirm sign up
- `invite.html`: athlete invitation
- `recovery.html`: reset password
- `password-changed.html`: password changed notification

Action links use Supabase's `{{ .ConfirmationURL }}` for account confirmation and invitations. Password recovery wraps that one-time URL in `/auth/recovery`; opening the wrapper only displays a confirmation step, and the user button then forwards to Supabase for verification. This prevents email security scanners from consuming the one-time recovery link while it preserves the website and mobile redirect supplied to Supabase. The password-changed notice links to `{{ .SiteURL }}/forgot-password`.

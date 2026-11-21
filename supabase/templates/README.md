# Supabase Auth email templates

These files mirror the live templates in the `REPPD Website` Supabase project (`vimkqydfggdagwriwrkl`). Supabase Auth templates are configured in the dashboard, so changing these files alone does not update production.

- `confirmation.html`: confirm sign up
- `invite.html`: athlete invitation
- `recovery.html`: reset password
- `password-changed.html`: password changed notification

Action links use Supabase's `{{ .ConfirmationURL }}` for account confirmation and invitations. Password recovery sends the token hash and return destination to `/auth/recovery`; opening the page only displays a confirmation step, and the user button verifies the recovery token in the website action. This prevents email security scanners from consuming the one-time recovery link while preserving the website or mobile destination supplied to Supabase. The password-changed notice links to `{{ .SiteURL }}/forgot-password`.

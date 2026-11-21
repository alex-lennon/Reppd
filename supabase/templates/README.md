# Supabase Auth email templates

These files mirror the live templates in the `REPPD Website` Supabase project (`vimkqydfggdagwriwrkl`). Supabase Auth templates are configured in the dashboard, so changing these files alone does not update production.

- `confirmation.html`: confirm sign up
- `invite.html`: athlete invitation
- `recovery.html`: reset password
- `password-changed.html`: password changed notification

Action links use Supabase's `{{ .ConfirmationURL }}` for account confirmation, invitations, and password recovery. The website's recovery request redirects through `/auth/callback?next=/update-password`; the callback verifies the recovery token before opening the password form. The password-changed notice links to `{{ .SiteURL }}/forgot-password`.

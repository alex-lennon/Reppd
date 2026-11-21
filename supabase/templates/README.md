# Supabase Auth email templates

`recovery.html` is the source for the production **Reset password** email template in the `REPPD Website` Supabase project (`vimkqydfggdagwriwrkl`). Supabase Auth templates are configured in the dashboard, so changing this file alone does not update production.

The template uses the canonical `{{ .ConfirmationURL }}` placeholder. The website's reset request supplies `/auth/callback?next=/update-password` as the redirect, and the callback verifies the recovery token before opening the password form.

import { supabase } from '@/lib/supabase';

const site = process.env.EXPO_PUBLIC_REPPD_SITE_URL || 'https://www.reppd.xyz';

export async function deleteSignedInAccount(accountId: string) {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token || session.user.id !== accountId) throw new Error('Sign in again to continue.');
  const response = await fetch(new URL('/api/mobile/account/delete', site), {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: 'delete' }),
  }).catch(() => null);
  if (!response) throw new Error('Deletion could not be confirmed. Check your connection before trying again.');
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.deleted !== true) {
    throw new Error(typeof result.error === 'string' ? result.error : 'Your account could not be deleted. Try again or contact support.');
  }
  const current = (await supabase.auth.getSession()).data.session;
  if (current?.user.id === accountId) await supabase.auth.signOut({ scope: 'local' });
}

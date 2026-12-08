const site = process.env.EXPO_PUBLIC_REPPD_SITE_URL || 'https://www.reppd.xyz';
export const nativeTrainingRequests = process.env.EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS === 'true';

type Create = { action: 'create'; slug: string; key: string; name: string; weeks: number | null; pence: number; note: string };
type Cancel = { action: 'cancel'; id: string };
export type RequestResult = 'saved' | 'existing' | 'website' | 'sign-in' | 'runner-only' | 'changed' | 'unconfirmed';

export async function manageTrainingRequest(token: string, input: Create | Cancel): Promise<RequestResult> {
  if (!nativeTrainingRequests) return 'website';
  if (!token) return 'sign-in';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(new URL('/api/mobile/training-requests', site).toString(), {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    const value = await response.json().catch(() => null);
    if (response.status === 404 && (!value || value.code === 'WEB_ONLY')) return 'website';
    if (response.status === 401) return 'sign-in';
    if (response.status === 403) return 'runner-only';
    if (response.status === 409 || (response.status === 404 && input.action === 'create')) return 'changed';
    if (response.ok && value?.status === (input.action === 'create' ? 'pending' : 'cancelled')) {
      return value.alreadyPending === true && input.action === 'create' ? 'existing' : 'saved';
    }
    // Do not automatically retry or use another endpoint when the write may have committed.
    return 'unconfirmed';
  } catch {
    return 'unconfirmed';
  } finally {
    clearTimeout(timeout);
  }
}

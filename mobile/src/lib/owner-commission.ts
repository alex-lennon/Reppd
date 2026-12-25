import { supabase } from '@/lib/supabase';

const site = process.env.EXPO_PUBLIC_REPPD_SITE_URL;
export const nativeOwnerCommission = process.env.EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION === 'true';

export type Commission = {
  allTimePence: number;
  monthPence: number;
  estimatedBookingCount: number;
};

export type CommissionResult =
  | { kind: 'available'; commission: Commission }
  | { kind: 'hidden' }
  | { kind: 'unavailable' };

function isCommission(value: unknown): value is Commission {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  const values = [data.allTimePence, data.monthPence, data.estimatedBookingCount];
  return values.every(n => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) &&
    (data.monthPence as number) <= (data.allTimePence as number);
}

export async function loadOwnerCommission(userId: string, signal: AbortSignal): Promise<CommissionResult> {
  // Never fall back to the production origin for an unreleased route.
  if (!nativeOwnerCommission || !site || signal.aborted) return { kind: 'hidden' };
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, 12000);
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (controller.signal.aborted || error || !session?.access_token || session.user.id !== userId) return { kind: 'hidden' };
    const response = await fetch(new URL('/api/mobile/owner/commission', site).toString(), {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${session.access_token}` },
      signal: controller.signal,
    });
    if (response.status === 401 || response.status === 403 || response.status === 404) return { kind: 'hidden' };
    if (!response.ok) return { kind: 'unavailable' };
    const value = await response.json().catch(() => null);
    const current = await supabase.auth.getSession();
    if (controller.signal.aborted || current.error || current.data.session?.user.id !== userId) return { kind: 'hidden' };
    return isCommission(value?.commission)
      ? { kind: 'available', commission: value.commission }
      : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}

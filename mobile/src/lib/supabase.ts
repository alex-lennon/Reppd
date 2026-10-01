import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient, processLock } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const hasSupabaseConfig = Boolean(url && publishableKey);

const missingConfig = 'Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to mobile/.env.local.';
const supabaseUrl = url || 'https://missing-config.supabase.co';
const supabaseKey = publishableKey || 'missing-config';

// SecureStore has per-item size limits, so split persisted sessions across small values.
const secureStorage = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.count`));
    if (!Number.isFinite(count) || count < 1 || count > 32) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return parts.every((part) => part !== null) ? parts.join('') : null;
  },
  async setItem(key: string, value: string) {
    const size = 1800;
    const parts = value.match(new RegExp(`.{1,${size}}`, 'gs')) ?? [];
    await Promise.all(parts.map((part, i) => SecureStore.setItemAsync(`${key}.${i}`, part)));
    const oldCount = Number(await SecureStore.getItemAsync(`${key}.count`)) || 0;
    await Promise.all(Array.from({ length: Math.max(0, oldCount - parts.length) }, (_, i) => SecureStore.deleteItemAsync(`${key}.${parts.length + i}`)));
    await SecureStore.setItemAsync(`${key}.count`, String(parts.length));
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.count`)) || 0;
    await Promise.all(Array.from({ length: Math.min(count, 32) }, (_, i) => SecureStore.deleteItemAsync(`${key}.${i}`)));
    await SecureStore.deleteItemAsync(`${key}.count`);
  },
};

// Public reads intentionally have no persisted session: available_slots is granted to anon only.
export const publicSupabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: Platform.OS === 'web' ? undefined : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: Platform.OS === 'web' ? 'implicit' : 'pkce',
    lock: processLock,
  },
});

export function requireSupabaseConfig() {
  if (!hasSupabaseConfig) throw new Error(missingConfig);
}

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

export default function AuthCallbackScreen() {
  const { code, next } = useLocalSearchParams<{ code?: string; next?: string }>();
  const router = useRouter();
  const handled = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (handled.current) return;
    if (typeof code !== 'string' || !code) {
      setError('This email link is incomplete or has expired. Request a new one and open it on this phone.');
      return;
    }
    handled.current = true;
    void (async () => {
      try {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          setError('This email link has expired or was already used. Request a new link and open it on this phone.');
          return;
        }
        router.replace(next === 'update-password' ? '/update-password' : '/auth-confirmed');
      } catch {
        setError('We could not connect to confirm this link. Check your connection and request a new one if it has expired.');
      }
    })();
  }, [code, next, router]);

  return <AppScreen>
    <Wordmark /><Eyebrow>SECURE ACCOUNT LINK</Eyebrow>
    {error ? <Notice title="Link could not be used" body={error} /> : <><Notice title="Confirming your link" body="Please wait while REPPD checks your email link." /><ActivityIndicator color={colors.red} /></>}
  </AppScreen>;
}

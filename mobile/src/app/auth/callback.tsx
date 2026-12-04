import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

export default function AuthCallbackScreen() {
  const { code, token_hash: tokenHash, type, next } = useLocalSearchParams<{
    code?: string;
    next?: string;
    token_hash?: string;
    type?: string;
  }>();
  const router = useRouter();
  const handled = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (handled.current) return;
    const hasCode = typeof code === 'string' && !!code;
    const hasRecoveryToken =
      next === 'update-password' &&
      type === 'recovery' &&
      typeof tokenHash === 'string' &&
      !!tokenHash;
    if (!hasCode && !hasRecoveryToken) {
      setError('This email link is incomplete or has expired. Request a new one and open it on this phone.');
      return;
    }
    handled.current = true;
    void (async () => {
      try {
        const { error: exchangeError } = hasCode
          ? await supabase.auth.exchangeCodeForSession(code!)
          : await supabase.auth.verifyOtp({
              token_hash: tokenHash!,
              type: 'recovery',
            });
        if (exchangeError) {
          setError('This email link has expired or was already used. Request a new link and open it on this phone.');
          return;
        }
        router.replace(next === 'update-password' ? '/update-password' : next === 'signup-confirmed' ? '/complete-profile' : '/auth-confirmed');
      } catch {
        setError('We could not connect to confirm this link. Check your connection and request a new one if it has expired.');
      }
    })();
  }, [code, next, router, tokenHash, type]);

  return <AppScreen>
    <Wordmark /><Eyebrow>SECURE ACCOUNT LINK</Eyebrow>
    {error ? <Notice title="Link could not be used" body={error} /> : <><Notice title="Confirming your link" body="Please wait while REPPD checks your email link." /><ActivityIndicator color={colors.accent} /></>}
  </AppScreen>;
}

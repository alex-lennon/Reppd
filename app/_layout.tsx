import { Anton_400Regular } from '@expo-google-fonts/anton';
import { PublicSans_400Regular, PublicSans_700Bold } from '@expo-google-fonts/public-sans';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider, useRouter } from 'expo-router';
import type { Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { Colors as ThemeColors } from '@/constants/Theme';
import { AuthProvider, useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/lib/supabase';

// React Navigation's own DefaultTheme/DarkTheme (stock blue/white/grey) would
// otherwise paint the header bar, tab bar, and screen background underneath
// our content. Reppd is a single fixed dark maroon/gold brand rather than an
// adaptive light/dark app, so there's just one nav theme, built from
// constants/Theme.ts, applied regardless of the visitor's system setting.
const AppNavTheme: Theme = {
  dark: true,
  colors: {
    primary: ThemeColors.gold,
    background: ThemeColors.background,
    card: ThemeColors.background,
    text: ThemeColors.textPrimary,
    border: ThemeColors.border,
    notification: ThemeColors.gold,
  },
  fonts: {
    regular: { fontFamily: 'System', fontWeight: '400' },
    medium: { fontFamily: 'System', fontWeight: '500' },
    bold: { fontFamily: 'System', fontWeight: '700' },
    heavy: { fontFamily: 'System', fontWeight: '800' },
  },
};

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    Anton_400Regular,
    PublicSans_400Regular,
    PublicSans_700Bold,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  if (!loaded) {
    return null;
  }

  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}

function RootLayoutNav() {
  const { session, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync();
    }
  }, [isLoading]);

  useEffect(() => {
    // A password-reset email link sets a recovery session, which would
    // otherwise just drop the visitor into the ordinary (tabs) home screen
    // per the guard below -- route them to actually set a new password instead.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        router.replace('/reset-password');
      }
    });
    return () => subscription.unsubscribe();
  }, [router]);

  if (isLoading) {
    return null;
  }

  return (
    <ThemeProvider value={AppNavTheme}>
      <StatusBar style="light" />
      <Stack>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="athlete/[id]/index" options={{ title: 'Athlete' }} />
          <Stack.Screen name="athlete/[id]/book" options={{ title: 'Book a Call' }} />
          <Stack.Screen name="athlete/checkout-return" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        {/* Accessible regardless of auth state -- needed publicly for Stripe/Google
            review and for logged-out visitors to read before signing up. */}
        <Stack.Screen name="legal/privacy" options={{ title: 'Privacy Policy' }} />
        <Stack.Screen name="legal/terms" options={{ title: 'Terms of Service' }} />
        {/* Reached via the PASSWORD_RECOVERY redirect above, which fires
            regardless of the session guards -- must stay outside both. */}
        <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}

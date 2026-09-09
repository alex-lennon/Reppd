import { Anton_400Regular } from '@expo-google-fonts/anton';
import { PublicSans_400Regular, PublicSans_700Bold } from '@expo-google-fonts/public-sans';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider, useRouter } from 'expo-router';
import type { Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { Brand } from '@/constants/Brand';
import Colors from '@/constants/Colors';
import { AuthProvider, useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/lib/supabase';

// React Navigation's own DefaultTheme/DarkTheme (stock blue/white/grey) would
// otherwise paint the header bar, tab bar, and screen background underneath
// our content -- built from Colors.ts/Brand.ts so that chrome matches instead
// of just the Themed Text/View content sitting on top of it.
const LightNavTheme: Theme = {
  dark: false,
  colors: {
    primary: Brand.primary,
    background: Colors.light.background,
    card: Colors.light.background,
    text: Colors.light.text,
    border: Brand.border,
    notification: Brand.primary,
  },
  fonts: {
    regular: { fontFamily: 'System', fontWeight: '400' },
    medium: { fontFamily: 'System', fontWeight: '500' },
    bold: { fontFamily: 'System', fontWeight: '700' },
    heavy: { fontFamily: 'System', fontWeight: '800' },
  },
};

const DarkNavTheme: Theme = {
  dark: true,
  colors: {
    primary: Brand.accent,
    background: Colors.dark.background,
    card: Colors.dark.background,
    text: Colors.dark.text,
    border: 'rgba(255,255,255,0.12)',
    notification: Brand.accent,
  },
  fonts: LightNavTheme.fonts,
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
  const colorScheme = useColorScheme();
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
    <ThemeProvider value={colorScheme === 'dark' ? DarkNavTheme : LightNavTheme}>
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
        <Stack.Screen name="reset-password" options={{ title: 'Reset Password' }} />
      </Stack>
    </ThemeProvider>
  );
}

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { AuthProvider } from '@/providers/auth';
import { colors } from '@/theme';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ ReppdMono: require('@/assets/fonts/tt-interphases-pro-mono-bold.ttf') });
  if (!fontsLoaded) return null;
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" options={{ presentation: 'modal' }} />
        <Stack.Screen name="signup" options={{ presentation: 'modal' }} />
        <Stack.Screen name="forgot-password" options={{ presentation: 'modal' }} />
        <Stack.Screen name="update-password" options={{ presentation: 'modal' }} />
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="auth-confirmed" />
        <Stack.Screen name="athletes/[id]" />
        <Stack.Screen name="session/[id]" />
        <Stack.Screen name="payment/[id]" />
      </Stack>
    </AuthProvider>
  );
}

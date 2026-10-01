import { Tabs } from 'expo-router';
import { colors } from '@/theme';

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.line, height: 62, paddingTop: 8 },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'DISCOVER', tabBarLabel: 'Discover' }} />
      <Tabs.Screen name="bookings" options={{ title: 'BOOKINGS', tabBarLabel: 'Bookings' }} />
      <Tabs.Screen name="account" options={{ title: 'ACCOUNT', tabBarLabel: 'Account' }} />
    </Tabs>
  );
}

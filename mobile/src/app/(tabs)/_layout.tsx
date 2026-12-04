import { Tabs } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Platform, Text, type ColorValue } from 'react-native';
import { colors } from '@/theme';

function icon(name: SymbolViewProps['name'], fallback: string) {
  return ({ color }: { color: ColorValue }) => Platform.OS === 'ios' ?
    <SymbolView name={name} tintColor={color} size={19} /> :
    <Text accessible={false} style={{ color, fontSize: 17 }}>{fallback}</Text>;
}

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.line },
      tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('house', '⌂') }} />
      <Tabs.Screen name="bookings" options={{ title: 'Bookings', tabBarIcon: icon('calendar', '▦') }} />
      <Tabs.Screen name="calls" options={{ title: 'Calls', tabBarIcon: icon('video', '▷') }} />
      <Tabs.Screen name="training-plans" options={{ title: 'Training Plans', tabBarIcon: icon('list.bullet.rectangle', '☷') }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person.crop.circle', '◉') }} />
    </Tabs>
  );
}

import { Tabs } from 'expo-router';
import { Pressable } from 'react-native';
import { colors } from '@/theme';

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.line, height: 68, paddingTop: 8, paddingBottom: 8 },
      tabBarLabelStyle: { fontFamily: 'ReppdMono', fontSize: 9, letterSpacing: 0.3 },
      tabBarItemStyle: { marginHorizontal: 3, borderRadius: 24 },
      tabBarButton: (props) => {
        const { ref: _ref, ...buttonProps } = props;
        return <Pressable {...buttonProps} style={({ pressed }) => [
          { borderRadius: 24, borderWidth: props.accessibilityState?.selected ? 2 : 0, borderColor: props.accessibilityState?.selected ? colors.red : 'transparent', backgroundColor: props.accessibilityState?.selected ? '#191919' : 'transparent', opacity: pressed ? 0.78 : 1 },
        ]} />;
      },
    }}>
      <Tabs.Screen name="index" options={{ title: 'HOME', tabBarLabel: 'HOME' }} />
      <Tabs.Screen name="bookings" options={{ title: 'BOOKINGS', tabBarLabel: 'BOOKINGS' }} />
      <Tabs.Screen name="calls" options={{ title: 'CALLS', tabBarLabel: 'CALLS' }} />
      <Tabs.Screen name="training-plans" options={{ title: 'TRAINING PLANS', tabBarLabel: 'PLANS' }} />
      <Tabs.Screen name="account" options={{ title: 'ACCOUNT', tabBarLabel: 'ACCOUNT' }} />
    </Tabs>
  );
}

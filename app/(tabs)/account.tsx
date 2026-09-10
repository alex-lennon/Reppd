import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Header } from '@/components/ui/Header';
import { Colors, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';

export default function AccountScreen() {
  const { session, profile, signOut } = useAuth();

  return (
    <View style={styles.container}>
      <Header title="Account" align="center" />

      <View style={styles.separator} />

      <Text style={styles.name}>{profile?.full_name ?? session?.user.email}</Text>
      <Text style={styles.email}>{session?.user.email}</Text>
      <Text style={styles.role}>{profile?.role}</Text>

      <Button label="Sign Out" variant="outline" onPress={() => signOut()} style={styles.button} />

      <View style={styles.legalRow}>
        <Link href="/legal/terms">
          <Text style={styles.legalLink}>Terms of Service</Text>
        </Link>
        <Link href="/legal/privacy">
          <Text style={styles.legalLink}>Privacy Policy</Text>
        </Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.background,
    padding: Spacing.xl,
  },
  separator: {
    marginVertical: Spacing.xxl,
    height: 1,
    width: '80%',
    backgroundColor: Colors.border,
  },
  name: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.bodyLarge,
    color: Colors.textPrimary,
  },
  email: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
  },
  role: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.textSecondary,
    textTransform: 'capitalize',
  },
  button: {
    marginTop: Spacing.xxl,
    minWidth: 200,
  },
  legalRow: {
    flexDirection: 'row',
    gap: Spacing.xl,
    marginTop: Spacing.xxl,
  },
  legalLink: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.gold,
  },
});

import { Link } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { useAuth } from '@/contexts/AuthProvider';
import { Brand } from '@/constants/Brand';
import { Fonts } from '@/constants/Fonts';

export default function AccountScreen() {
  const { session, profile, signOut } = useAuth();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Account</Text>
      <View style={styles.separator} lightColor={Brand.border} darkColor="rgba(255,255,255,0.1)" />
      <Text>{profile?.full_name ?? session?.user.email}</Text>
      <Text>{session?.user.email}</Text>
      <Text style={styles.role}>{profile?.role}</Text>

      <Pressable style={styles.button} onPress={() => signOut()}>
        <Text style={styles.buttonText}>Sign Out</Text>
      </Pressable>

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
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    fontFamily: Fonts.display,
  },
  separator: {
    marginVertical: 30,
    height: 1,
    width: '80%',
  },
  role: {
    textTransform: 'capitalize',
    opacity: 0.6,
  },
  button: {
    marginTop: 24,
    backgroundColor: Brand.danger,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  legalRow: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 32,
  },
  legalLink: {
    fontSize: 13,
    color: Brand.primary,
  },
});

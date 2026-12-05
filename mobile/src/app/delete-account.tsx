import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { ActionButton, AppScreen, Notice } from '@/components/common';
import { useAuth } from '@/providers/auth';
import { deleteSignedInAccount } from '@/lib/account-deletion';
import { colors, spacing } from '@/theme';

function DeleteForm({ accountId }: { accountId: string }) {
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  const { refresh } = useAuth();

  async function submit() {
    if (confirmation !== 'DELETE' || busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteSignedInAccount(accountId);
      await refresh();
      router.replace('/account');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Deletion could not be confirmed.');
    } finally { setBusy(false); }
  }

  return <>
    <Notice title="This can’t be undone" body="This deletes your account and removes your personal data. Anonymised booking records are retained." />
    <Text style={styles.copy}>Type DELETE to confirm.</Text>
    <TextInput value={confirmation} onChangeText={setConfirmation} accessibilityLabel="Type DELETE to confirm"
      autoCapitalize="characters" autoCorrect={false} autoComplete="off" editable={!busy} maxLength={6} style={styles.input} />
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <ActionButton title="Permanently delete my account" disabled={confirmation !== 'DELETE'} busy={busy} onPress={() => void submit()} />
    <ActionButton title="Keep my account" secondary disabled={busy} onPress={() => router.replace('/account')} />
  </>;
}

export default function DeleteAccountScreen() {
  const { user, loading } = useAuth();
  const router = useRouter();
  return <AppScreen>
    <Text accessibilityRole="header" style={styles.heading}>Delete account</Text>
    {user ? <DeleteForm key={user.id} accountId={user.id} /> :
      !loading && <Notice title="Sign in to continue" body="You must be signed in to delete your account."
        action={<ActionButton title="Log in" onPress={() => router.push('/login')} />} />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 38, fontWeight: '900' },
  copy: { color: colors.ink, fontSize: 16 },
  input: { color: colors.ink, minHeight: 48, borderColor: colors.line, borderWidth: 1, paddingHorizontal: spacing.md, fontSize: 18 },
  error: { color: colors.danger, fontSize: 15 },
});

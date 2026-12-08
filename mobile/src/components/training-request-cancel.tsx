import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '@/components/common';
import { manageTrainingRequest, nativeTrainingRequests, type RequestResult } from '@/lib/training-requests-api';
import { openReppdPath } from '@/lib/web';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

export function TrainingRequestCancel({ id, onCancelled, onRefresh }: {
  id: string; onCancelled: () => void; onRefresh: () => Promise<void>;
}) {
  const { session } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RequestResult | null>(null);
  const [webError, setWebError] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const inFlight = useRef(false);

  async function cancel() {
    if (inFlight.current || !confirm) return;
    inFlight.current = true;
    setBusy(true);
    const outcome = await manageTrainingRequest(session?.access_token ?? '', { action: 'cancel', id });
    setBusy(false);
    setConfirm(false);
    setResult(outcome);
    inFlight.current = false;
    if (outcome === 'saved') onCancelled();
  }

  async function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setRefreshError(false);
    try {
      await onRefresh();
      setResult(null);
    } catch {
      setRefreshError(true);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <View style={styles.actions}>
    {!nativeTrainingRequests || result === 'website' ? <>
      <ActionButton title="Manage request on Reppd website" secondary onPress={() => {
        setWebError(false);
        void openReppdPath('/training-plans#training-requests').catch(() => setWebError(true));
      }} />
      {webError ? <Text accessibilityRole="alert" style={styles.copy}>The request page couldn’t be opened. Try again.</Text> : null}
    </> : confirm ? <>
      <Text style={styles.copy}>Cancel this training request?</Text>
      <ActionButton title="Confirm cancellation" busy={busy} onPress={() => void cancel()} />
      <ActionButton title="Keep request" secondary disabled={busy} onPress={() => setConfirm(false)} />
    </> : result === 'changed' || result === 'unconfirmed' ? <>
      <Text accessibilityRole="alert" style={styles.copy}>{result === 'changed'
        ? 'This request may already have a response. Refresh to check.'
        : 'We couldn’t confirm cancellation. Refresh to check its status.'}</Text>
      {refreshError ? <Text accessibilityRole="alert" style={styles.copy}>Requests couldn’t be refreshed. Try again.</Text> : null}
      <ActionButton title="Refresh training requests" busy={busy} secondary onPress={() => void refresh()} />
    </> : <>
      <ActionButton title="Cancel request" secondary onPress={() => { setResult(null); setConfirm(true); }} />
      {result === 'sign-in' ? <Text accessibilityRole="alert" style={styles.copy}>Sign in again to manage this request.</Text> : null}
      {result === 'runner-only' ? <Text accessibilityRole="alert" style={styles.copy}>Use a runner account to manage your requests.</Text> : null}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
});

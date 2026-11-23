import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { Field } from '@/components/account/field';
import { useAuth } from '@/providers/auth';
import { isValidBirthDate } from '@/lib/age';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme';

export default function CompleteProfileScreen() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { user, loading: authLoading } = useAuth();
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [savedBirthDate, setSavedBirthDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [error, setError] = useState('');
  const destination = useMemo(() => typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/(tabs)', [next]);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, router, user]);
  useEffect(() => {
    let active = true;
    if (!user) { setLoadingProfile(!authLoading); return () => { active = false; }; }
    void supabase.from('members').select('full_name,date_of_birth').eq('id', user.id).maybeSingle().then(({ data, error: loadError }) => {
      if (!active) return;
      if (loadError) setError('We could not load your account. Please try again.');
      if (data) {
        setName(data.full_name || '');
        setBirthDate(data.date_of_birth || '');
        setSavedBirthDate(!!data.date_of_birth);
      }
      setLoadingProfile(false);
    });
    return () => { active = false; };
  }, [authLoading, user?.id]);

  const save = async () => {
    if (!user || !name.trim() || !isValidBirthDate(birthDate)) {
      setError('Enter your name and a valid date of birth. You must be at least 13.');
      return;
    }
    setBusy(true); setError('');
    try {
      const { error: saveError } = await supabase.rpc('complete_my_profile', {
        p_full_name: name.trim(),
        p_birth_date: birthDate,
      });
      if (saveError) { setError('We could not save your details. Check them and try again.'); return; }
      router.replace(destination as never);
    } catch {
      setError('We could not connect. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><AppScreen>
    <Wordmark /><Eyebrow>FINISH YOUR ACCOUNT</Eyebrow><Text style={styles.heading}>One last step.</Text>
    <Text style={styles.copy}>Add your name and date of birth to finish setting up your account.</Text>
    {loadingProfile || authLoading ? <ActivityIndicator color={colors.red} /> : <>
      {error ? <Notice title="Could not save your details" body={error} /> : null}
      <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" returnKeyType="next" maxLength={100} />
      <Field label="Date of birth · YYYY-MM-DD" value={birthDate} onChangeText={setBirthDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" returnKeyType="done" maxLength={10} editable={!savedBirthDate} />
      <Text style={styles.note}>{savedBirthDate ? 'Your date of birth is already saved.' : 'You must be at least 13. We use this to apply booking-safety requirements and don’t verify it against ID.'}</Text>
      <ActionButton title={busy ? 'SAVING…' : 'SAVE & CONTINUE'} onPress={() => void save()} disabled={!user || !name.trim() || !isValidBirthDate(birthDate)} busy={busy} />
      <View style={styles.links}>
        <Text style={styles.note}>By continuing, you agree to REPPD’s booking terms and acknowledge the privacy notice.</Text>
      </View>
    </>}
  </AppScreen></KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { color: colors.ink, fontSize: 38, lineHeight: 40, fontWeight: '900', letterSpacing: -1.5 },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  links: { marginTop: spacing.xs },
});

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { AppScreen, Notice, Wordmark } from '@/components/common';
import type { Athlete } from '@/lib/types';
import { listAthletes } from '@/lib/directory';
import { colors, spacing } from '@/theme';

export default function HomeScreen() {
  const router = useRouter();
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setAthletes(await listAthletes());
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    return athletes.filter((athlete) =>
      `${athlete.name} ${athlete.location} ${athlete.specialties.join(' ')}`.toLowerCase().includes(search),
    );
  }, [athletes, query]);

  return <AppScreen>
    <View style={styles.brand}><Wordmark /></View>
    <View style={styles.searchRow}>
      <Pressable accessibilityRole="button" onPress={() => Keyboard.dismiss()} style={styles.searchButton}>
        <Text style={styles.searchLabel}>SEARCH</Text>
      </Pressable>
      <TextInput
        accessibilityLabel="Search athletes"
        placeholder=""
        placeholderTextColor={colors.muted}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => Keyboard.dismiss()}
        returnKeyType="search"
        style={styles.searchInput}
      />
    </View>
    {status === 'loading' && <Text style={styles.status}>Loading athletes…</Text>}
    {status === 'error' && <Notice title="Athletes unavailable" body="We couldn’t load the athlete list. Check your connection and try again." action={<Pressable onPress={() => void load()}><Text style={styles.retry}>TRY AGAIN ↗</Text></Pressable>} />}
    {status === 'ready' && <>
      <Text style={styles.resultCount}>{results.length} {results.length === 1 ? 'athlete' : 'athletes'} to learn from</Text>
      {results.length ? <View style={styles.list}>{results.map((athlete) => {
        const price = athlete.sessions.length ? Math.min(...athlete.sessions.map((session) => session.price_pence)) : null;
        return <Pressable
          key={athlete.id}
          accessibilityRole="link"
          accessibilityLabel={`View ${athlete.name}'s profile`}
          onPress={() => router.push(`/athletes/${athlete.id}`)}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        >
          <Text style={styles.name}>{athlete.name.toUpperCase()}</Text>
          {athlete.image ? <Image source={{ uri: athlete.image }} contentFit="cover" style={styles.photo} /> : <View style={[styles.photo, styles.placeholder]}><Text style={styles.placeholderLabel}>REPPD ATHLETE</Text><Text style={styles.placeholderName}>{athlete.name}</Text></View>}
          <Text style={styles.price}>{price === null ? 'COMING SOON' : `FROM ${new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: price % 100 ? 2 : 0 }).format(price / 100)}`}</Text>
        </Pressable>;
      })}</View> : <Text style={styles.empty}>No athletes match your search.</Text>}
    </>}
  </AppScreen>;
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.md },
  searchRow: { minHeight: 52, borderWidth: 1, borderColor: '#A5A5A5', borderRadius: 28, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md },
  searchInput: { flex: 1, color: colors.ink, fontSize: 14, minHeight: 48 },
  searchButton: { minHeight: 46, justifyContent: 'center', paddingHorizontal: spacing.md },
  searchLabel: { color: colors.paper, fontFamily: 'ReppdMono', fontSize: 10, letterSpacing: 0.3 },
  resultCount: { color: colors.paper, fontFamily: 'ReppdMono', fontSize: 12, marginTop: spacing.xl },
  status: { color: colors.muted, fontSize: 14 },
  list: { width: '100%', maxWidth: 440, alignSelf: 'flex-start', gap: spacing.lg },
  card: { width: '100%', paddingHorizontal: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.md, borderWidth: 1, borderColor: '#F2F2F2', borderRadius: 4, alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.75 },
  name: { color: colors.paper, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.7, textAlign: 'center', minHeight: 30 },
  photo: { width: '100%', aspectRatio: 0.93, backgroundColor: '#181818' },
  placeholder: { padding: spacing.md, justifyContent: 'space-between' },
  placeholderLabel: { color: colors.muted, fontSize: 10, letterSpacing: 1 },
  placeholderName: { color: colors.paper, fontSize: 34, fontWeight: '900' },
  price: { color: colors.paper, fontFamily: 'ReppdMono', fontSize: 10, marginTop: spacing.xs },
  empty: { color: colors.muted, fontSize: 14 },
  retry: { color: colors.lime, fontSize: 12, fontWeight: '900' },
});

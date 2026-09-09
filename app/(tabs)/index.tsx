import { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'expo-router/head';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
} from 'react-native';

import { StarRatingDisplay } from '@/components/StarRating';
import { Text, View } from '@/components/Themed';
import { Brand, CardShadow } from '@/constants/Brand';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry, AthleteRating } from '@/types/database';
import { Fonts } from '@/constants/Fonts';

export default function BrowseScreen() {
  const router = useRouter();
  const [athletes, setAthletes] = useState<AthleteDirectoryEntry[]>([]);
  const [ratings, setRatings] = useState<Map<string, AthleteRating>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedSport, setSelectedSport] = useState<string | null>(null);

  const loadAthletes = useCallback(async () => {
    const [{ data, error: fetchError }, { data: ratingsData }] = await Promise.all([
      supabase.from('athlete_directory').select('*').order('full_name', { ascending: true }),
      supabase.from('athlete_ratings').select('*'),
    ]);

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setError(null);
      setAthletes(data);
      setRatings(new Map((ratingsData ?? []).map((r) => [r.athlete_id, r])));
    }
  }, []);

  useEffect(() => {
    loadAthletes().finally(() => setIsLoading(false));
  }, [loadAthletes]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await loadAthletes();
    setIsRefreshing(false);
  };

  const sports = useMemo(
    () => Array.from(new Set(athletes.map((a) => a.sport))).sort(),
    [athletes]
  );

  const filteredAthletes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return athletes.filter((a) => {
      if (selectedSport && a.sport !== selectedSport) return false;
      if (!q) return true;
      return a.full_name.toLowerCase().includes(q) || a.sport.toLowerCase().includes(q);
    });
  }, [athletes, query, selectedSport]);

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <>
      <Head>
        <title>Browse Athletes — Reppd</title>
        <meta
          name="description"
          content="Book a paid 1-hour video call with an elite UK distance runner."
        />
      </Head>
      <FlatList
        contentContainerStyle={styles.list}
        data={filteredAthletes}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
        ListHeaderComponent={
          <View>
            <Text style={styles.title}>Browse Athletes</Text>
            <TextInput
              style={styles.search}
              placeholder="Search by name or sport"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              clearButtonMode="while-editing"
            />
            {sports.length > 1 && (
              <View style={styles.chipRow}>
                <Chip
                  label="All"
                  selected={selectedSport === null}
                  onPress={() => setSelectedSport(null)}
                />
                {sports.map((sport) => (
                  <Chip
                    key={sport}
                    label={sport}
                    selected={selectedSport === sport}
                    onPress={() => setSelectedSport(sport === selectedSport ? null : sport)}
                  />
                ))}
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.centered}>
            <Text>
              {error ?? (athletes.length === 0 ? 'No athletes yet — check back soon.' : 'No athletes match your search.')}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => router.push(`/athlete/${item.id}`)}>
            {item.photo_url ? (
              <Image source={{ uri: item.photo_url }} style={styles.photo} />
            ) : (
              <View style={styles.photoPlaceholder} />
            )}
            <View style={styles.cardInfo}>
              <Text style={styles.name}>{item.full_name}</Text>
              <Text style={styles.sport}>{item.sport}</Text>
              {ratings.has(item.id) && (
                <StarRatingDisplay
                  rating={ratings.get(item.id)!.avg_rating}
                  count={ratings.get(item.id)!.review_count}
                />
              )}
              <Text style={styles.rate}>£{item.hourly_rate_gbp}/hr</Text>
            </View>
          </Pressable>
        )}
      />
    </>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.chip, selected && styles.chipSelected]} onPress={onPress}>
      <Text style={selected ? styles.chipTextSelected : styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    fontFamily: Fonts.display,
    marginBottom: 12,
  },
  search: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    marginBottom: 12,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipSelected: {
    borderColor: Brand.primary,
    backgroundColor: Brand.primaryMuted,
  },
  chipText: {
    fontSize: 13,
  },
  chipTextSelected: {
    fontSize: 13,
    color: Brand.primary,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 14,
    alignItems: 'center',
    ...CardShadow,
  },
  photo: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  photoPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Brand.surfaceMuted,
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  sport: {
    opacity: 0.7,
  },
  rate: {
    fontWeight: '600',
    fontFamily: Fonts.mono,
    color: Brand.primary,
  },
});

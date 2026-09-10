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
  Text,
  View,
} from 'react-native';

import { StarRatingDisplay } from '@/components/StarRating';
import { Card } from '@/components/ui/Card';
import { Header } from '@/components/ui/Header';
import { TextField } from '@/components/ui/TextField';
import { Colors, Radius, Spacing, Typography } from '@/constants/Theme';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry, AthleteRating } from '@/types/database';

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
        <ActivityIndicator color={Colors.gold} />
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
        style={styles.screen}
        contentContainerStyle={styles.list}
        data={filteredAthletes}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={Colors.gold} />
        }
        ListHeaderComponent={
          <View>
            <Header eyebrow="Athletes. For athletes." title="Browse" />
            <View style={styles.searchWrap}>
              <TextField
                placeholder="Search by name or sport"
                value={query}
                onChangeText={setQuery}
                autoCapitalize="none"
                clearButtonMode="while-editing"
              />
            </View>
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
            <Text style={styles.emptyText}>
              {error ?? (athletes.length === 0 ? 'No athletes yet — check back soon.' : 'No athletes match your search.')}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Card style={styles.card} onPress={() => router.push(`/athlete/${item.id}`)}>
            {item.photo_url ? (
              <Image source={{ uri: item.photo_url }} style={styles.photo} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Text style={styles.photoInitial}>{item.full_name.charAt(0).toUpperCase()}</Text>
              </View>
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
          </Card>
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
  screen: {
    backgroundColor: Colors.background,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
    backgroundColor: Colors.background,
  },
  emptyText: {
    fontFamily: Typography.body,
    color: Colors.textSecondary,
  },
  list: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.md,
  },
  searchWrap: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  chip: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs + 2,
  },
  chipSelected: {
    borderColor: Colors.gold,
    backgroundColor: Colors.gold,
  },
  chipText: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.textSecondary,
  },
  chipTextSelected: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.small,
    color: Colors.textOnGold,
  },
  card: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'center',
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
    backgroundColor: Colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoInitial: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.h3,
    color: Colors.gold,
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.bodyLarge,
    color: Colors.textPrimary,
  },
  sport: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
  },
  rate: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.body,
    color: Colors.gold,
    marginTop: 2,
  },
});

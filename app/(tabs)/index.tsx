import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry } from '@/types/database';

export default function BrowseScreen() {
  const router = useRouter();
  const [athletes, setAthletes] = useState<AthleteDirectoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAthletes = useCallback(async () => {
    const { data, error: fetchError } = await supabase
      .from('athlete_directory')
      .select('*')
      .order('full_name', { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setError(null);
      setAthletes(data);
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

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <FlatList
      contentContainerStyle={styles.list}
      data={athletes}
      keyExtractor={(item) => item.id}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
      ListHeaderComponent={
        <Text style={styles.title}>Browse Athletes</Text>
      }
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text>{error ?? 'No athletes yet — check back soon.'}</Text>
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
            <Text style={styles.rate}>£{item.hourly_rate_gbp}/hr</Text>
          </View>
        </Pressable>
      )}
    />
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
    marginBottom: 12,
  },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 12,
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
    backgroundColor: '#e5e5e5',
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
  },
  sport: {
    opacity: 0.7,
  },
  rate: {
    fontWeight: '600',
    color: '#2f95dc',
  },
});

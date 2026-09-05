import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry } from '@/types/database';

export default function AthleteDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const [athlete, setAthlete] = useState<AthleteDirectoryEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('athlete_directory')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError(fetchError.message);
        } else {
          setAthlete(data);
        }
        setIsLoading(false);
      });
  }, [id]);

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  if (error || !athlete) {
    return (
      <View style={styles.centered}>
        <Text>{error ?? 'Athlete not found.'}</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {athlete.photo_url ? (
        <Image source={{ uri: athlete.photo_url }} style={styles.photo} />
      ) : (
        <View style={styles.photoPlaceholder} />
      )}

      <Text style={styles.name}>{athlete.full_name}</Text>
      <Text style={styles.sport}>{athlete.sport}</Text>
      <Text style={styles.rate}>£{athlete.hourly_rate_gbp}/hr</Text>

      {athlete.bio && <Text style={styles.bio}>{athlete.bio}</Text>}

      {athlete.achievements.length > 0 && (
        <View style={styles.achievements}>
          <Text style={styles.sectionTitle}>Achievements</Text>
          {athlete.achievements.map((achievement) => (
            <Text key={achievement}>• {achievement}</Text>
          ))}
        </View>
      )}

      {session?.user.id !== athlete.id &&
        (athlete.stripe_onboarding_complete ? (
          <Pressable
            style={styles.bookButton}
            onPress={() => router.push(`/athlete/${athlete.id}/book`)}>
            <Text style={styles.bookButtonText}>Book a call</Text>
          </Pressable>
        ) : (
          <Text style={styles.notBookable}>Not yet accepting bookings.</Text>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  photo: {
    width: 140,
    height: 140,
    borderRadius: 70,
    marginBottom: 8,
  },
  photoPlaceholder: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#e5e5e5',
    marginBottom: 8,
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  sport: {
    fontSize: 16,
    opacity: 0.7,
  },
  rate: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2f95dc',
    marginBottom: 8,
  },
  bio: {
    textAlign: 'center',
    marginBottom: 8,
  },
  achievements: {
    alignSelf: 'stretch',
    gap: 4,
  },
  sectionTitle: {
    fontWeight: '600',
    marginBottom: 4,
  },
  bookButton: {
    alignSelf: 'stretch',
    backgroundColor: '#2f95dc',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  bookButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  notBookable: {
    marginTop: 16,
    opacity: 0.6,
  },
});

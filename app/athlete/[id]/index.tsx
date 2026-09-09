import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet } from 'react-native';

import { StarRatingDisplay } from '@/components/StarRating';
import { Text, View } from '@/components/Themed';
import { Brand, CardShadow } from '@/constants/Brand';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry, AthleteRating, Review } from '@/types/database';
import { Fonts } from '@/constants/Fonts';

type ReviewWithReviewer = Review & { reviewerName: string };

export default function AthleteDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const [athlete, setAthlete] = useState<AthleteDirectoryEntry | null>(null);
  const [rating, setRating] = useState<AthleteRating | null>(null);
  const [reviews, setReviews] = useState<ReviewWithReviewer[]>([]);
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

    supabase
      .from('athlete_ratings')
      .select('*')
      .eq('athlete_id', id)
      .maybeSingle()
      .then(({ data }) => setRating(data));

    supabase
      .from('reviews')
      .select('*')
      .eq('athlete_id', id)
      .order('created_at', { ascending: false })
      .then(async ({ data }) => {
        if (!data || data.length === 0) return;
        const buyerIds = Array.from(new Set(data.map((r) => r.buyer_id)));
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', buyerIds);
        const nameById = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
        setReviews(
          data.map((r) => ({ ...r, reviewerName: nameById.get(r.buyer_id) ?? 'A buyer' }))
        );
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

  const description =
    athlete.bio?.slice(0, 160) ??
    `Book a 1-hour video call with ${athlete.full_name}, ${athlete.sport} athlete, on Reppd.`;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: athlete.full_name }} />
      <Head>
        <title>{athlete.full_name} — Reppd</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={`${athlete.full_name} — Reppd`} />
        <meta property="og:description" content={description} />
        {athlete.photo_url && <meta property="og:image" content={athlete.photo_url} />}
      </Head>

      <View style={styles.column}>
        <View style={styles.hero}>
          {athlete.photo_url ? (
            <Image source={{ uri: athlete.photo_url }} style={styles.photo} />
          ) : (
            <View style={styles.photoPlaceholder}>
              <Text style={styles.photoInitial}>{athlete.full_name.charAt(0).toUpperCase()}</Text>
            </View>
          )}

          <Text style={styles.name}>{athlete.full_name}</Text>
          <Text style={styles.sport}>{athlete.sport}</Text>
          {rating && (
            <StarRatingDisplay rating={rating.avg_rating} count={rating.review_count} size={16} />
          )}
          <Text style={styles.rate}>£{athlete.hourly_rate_gbp}/hr</Text>

          {session?.user.id !== athlete.id &&
            (athlete.stripe_onboarding_complete ? (
              <Pressable
                style={({ pressed }) => [styles.bookButton, pressed && styles.bookButtonPressed]}
                onPress={() => router.push(`/athlete/${athlete.id}/book`)}>
                <Text style={styles.bookButtonText}>Book a call</Text>
              </Pressable>
            ) : (
              <Text style={styles.notBookable}>Not yet accepting bookings.</Text>
            ))}
        </View>

        {athlete.bio && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About</Text>
            <Text style={styles.bio}>{athlete.bio}</Text>
          </View>
        )}

        {athlete.achievements.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Achievements</Text>
            <View style={styles.achievementRow}>
              {athlete.achievements.map((achievement) => (
                <View key={achievement} style={styles.achievementPill}>
                  <Text style={styles.achievementText}>{achievement}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {reviews.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Reviews</Text>
            <View style={styles.reviewList}>
              {reviews.map((review) => (
                <View key={review.id} style={styles.reviewCard}>
                  <View style={styles.reviewHeader}>
                    <Text style={styles.reviewerName}>{review.reviewerName}</Text>
                    <StarRatingDisplay rating={review.rating} size={12} />
                  </View>
                  {review.comment && <Text style={styles.reviewComment}>{review.comment}</Text>}
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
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
  },
  column: {
    width: '100%',
    maxWidth: 480,
    gap: 28,
  },
  hero: {
    alignItems: 'center',
    gap: 4,
  },
  photo: {
    width: 132,
    height: 132,
    borderRadius: 66,
    marginBottom: 10,
    borderWidth: 3,
    borderColor: Brand.primaryMuted,
  },
  photoPlaceholder: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: Brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  photoInitial: {
    color: '#fff',
    fontSize: 48,
    fontWeight: '700',
    fontFamily: Fonts.bodyBold,
  },
  name: {
    fontSize: 24,
    fontWeight: '800',
    fontFamily: Fonts.display,
  },
  sport: {
    fontSize: 15,
    opacity: 0.65,
    marginBottom: 2,
  },
  rate: {
    fontSize: 17,
    fontWeight: '700',
    fontFamily: Fonts.mono,
    color: Brand.primary,
    marginTop: 4,
  },
  bookButton: {
    alignSelf: 'stretch',
    backgroundColor: Brand.primary,
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 18,
    width: '100%',
  },
  bookButtonPressed: {
    backgroundColor: Brand.primaryPressed,
  },
  bookButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts.bodyBold,
    letterSpacing: 0.2,
  },
  notBookable: {
    marginTop: 16,
    opacity: 0.6,
  },
  section: {
    alignSelf: 'stretch',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Fonts.bodyBold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    opacity: 0.5,
  },
  bio: {
    lineHeight: 22,
    opacity: 0.9,
  },
  achievementRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  achievementPill: {
    backgroundColor: Brand.primaryMuted,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  achievementText: {
    color: Brand.primary,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
    fontSize: 13,
  },
  reviewList: {
    gap: 10,
  },
  reviewCard: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 12,
    padding: 14,
    gap: 4,
    ...CardShadow,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewerName: {
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  reviewComment: {
    opacity: 0.85,
  },
});

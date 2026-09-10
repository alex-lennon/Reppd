import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { StarRatingDisplay } from '@/components/StarRating';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Colors, Radius, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry, AthleteRating, Review } from '@/types/database';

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
        <ActivityIndicator color={Colors.gold} />
      </View>
    );
  }

  if (error || !athlete) {
    return (
      <View style={styles.centered}>
        <Text style={styles.bodyText}>{error ?? 'Athlete not found.'}</Text>
      </View>
    );
  }

  const description =
    athlete.bio?.slice(0, 160) ??
    `Book a 1-hour video call with ${athlete.full_name}, ${athlete.sport} athlete, on Reppd.`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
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
              <Button
                label="Book a call"
                onPress={() => router.push(`/athlete/${athlete.id}/book`)}
                style={styles.bookButton}
              />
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
                <Card key={review.id} style={styles.reviewCard}>
                  <View style={styles.reviewHeader}>
                    <Text style={styles.reviewerName}>{review.reviewerName}</Text>
                    <StarRatingDisplay rating={review.rating} size={12} />
                  </View>
                  {review.comment && <Text style={styles.reviewComment}>{review.comment}</Text>}
                </Card>
              ))}
            </View>
          </View>
        )}
      </View>
    </ScrollView>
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
    backgroundColor: Colors.background,
  },
  bodyText: {
    fontFamily: Typography.body,
    color: Colors.textSecondary,
  },
  container: {
    padding: Spacing.xl,
    alignItems: 'center',
    paddingBottom: Spacing.xxxl,
  },
  column: {
    width: '100%',
    maxWidth: 480,
    gap: Spacing.xxl,
  },
  hero: {
    alignItems: 'center',
    gap: 4,
  },
  photo: {
    width: 132,
    height: 132,
    borderRadius: 66,
    marginBottom: Spacing.sm,
    borderWidth: 3,
    borderColor: Colors.gold,
  },
  photoPlaceholder: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 3,
    borderColor: Colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  photoInitial: {
    fontFamily: Typography.bodyBold,
    fontSize: 48,
    color: Colors.gold,
  },
  name: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.h2,
    color: Colors.textPrimary,
  },
  sport: {
    fontFamily: Typography.body,
    fontSize: Typography.size.subtitle,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  rate: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.subtitle,
    color: Colors.gold,
    marginTop: Spacing.xs,
  },
  bookButton: {
    alignSelf: 'stretch',
    width: '100%',
    marginTop: Spacing.lg,
  },
  notBookable: {
    fontFamily: Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.md,
  },
  section: {
    alignSelf: 'stretch',
    gap: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.eyebrow,
    color: Colors.gold,
  },
  bio: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    lineHeight: 22,
    color: Colors.textPrimary,
  },
  achievementRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  achievementPill: {
    backgroundColor: 'rgba(212, 160, 44, 0.12)',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  achievementText: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.small,
    color: Colors.gold,
  },
  reviewList: {
    gap: Spacing.sm,
  },
  reviewCard: {
    gap: 4,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewerName: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.body,
    color: Colors.textPrimary,
  },
  reviewComment: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
  },
});

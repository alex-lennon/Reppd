import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
} from 'react-native';

import { StarRatingDisplay, StarRatingInput } from '@/components/StarRating';
import { Text, View } from '@/components/Themed';
import { useAuth } from '@/contexts/AuthProvider';
import { getFunctionErrorMessage } from '@/lib/functionsError';
import { supabase } from '@/lib/supabase';
import { Brand, CardShadow } from '@/constants/Brand';
import type { Booking, Review } from '@/types/database';
import { Fonts } from '@/constants/Fonts';

type BookingRow = Booking & {
  counterpartyName: string;
  isBuyer: boolean;
  review: Review | null;
};

const STATUS_LABELS: Record<Booking['status'], string> = {
  pending_payment: 'Pending payment',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

export default function BookingsScreen() {
  const { session } = useAuth();
  const userId = session!.user.id;

  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [reviewingBookingId, setReviewingBookingId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const load = useCallback(async () => {
    const [{ data, error: fetchError }, { data: myReviews }] = await Promise.all([
      supabase
        .from('bookings')
        .select('*')
        .or(`buyer_id.eq.${userId},athlete_id.eq.${userId}`)
        .order('scheduled_start', { ascending: true }),
      supabase.from('reviews').select('*').eq('buyer_id', userId),
    ]);

    if (fetchError) {
      setError(fetchError.message);
      return;
    }

    const otherPartyIds = Array.from(
      new Set((data ?? []).map((b) => (b.buyer_id === userId ? b.athlete_id : b.buyer_id)))
    );

    const { data: profiles } = otherPartyIds.length
      ? await supabase.from('profiles').select('id, full_name').in('id', otherPartyIds)
      : { data: [] };

    const nameById = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
    const reviewByBookingId = new Map((myReviews ?? []).map((r) => [r.booking_id, r]));

    setError(null);
    setBookings(
      (data ?? []).map((b) => ({
        ...b,
        isBuyer: b.buyer_id === userId,
        counterpartyName: nameById.get(b.buyer_id === userId ? b.athlete_id : b.buyer_id) ?? 'Unknown',
        review: reviewByBookingId.get(b.id) ?? null,
      }))
    );
  }, [userId]);

  useEffect(() => {
    load().finally(() => setIsLoading(false));
  }, [load]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await load();
    setIsRefreshing(false);
  };

  const onCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    const { error: cancelError } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId)
      .eq('status', 'pending_payment');
    setCancellingId(null);
    if (cancelError) {
      setError(cancelError.message);
      return;
    }
    await load();
  };

  const onRefund = (bookingId: string) => {
    const message = 'The buyer will be refunded in full. This cannot be undone.';

    const doRefund = async () => {
      setRefundingId(bookingId);
      const { error: refundError } = await supabase.functions.invoke('stripe-refund-booking', {
        body: { bookingId },
      });
      setRefundingId(null);
      if (refundError) {
        setError(await getFunctionErrorMessage(refundError, 'Could not process refund.'));
        return;
      }
      await load();
    };

    // Alert.alert has no implementation on react-native-web — it silently does
    // nothing there, so this button would be a dead click on web without this branch.
    if (Platform.OS === 'web') {
      if (window.confirm(`Cancel this booking?\n\n${message}`)) {
        doRefund();
      }
      return;
    }

    Alert.alert('Cancel this booking?', message, [
      { text: 'Back', style: 'cancel' },
      { text: 'Cancel & refund', style: 'destructive', onPress: doRefund },
    ]);
  };

  const startReview = (bookingId: string) => {
    setReviewingBookingId(bookingId);
    setReviewRating(0);
    setReviewComment('');
  };

  const submitReview = async (booking: BookingRow) => {
    if (reviewRating < 1) {
      setError('Choose a star rating first.');
      return;
    }
    setIsSubmittingReview(true);
    const { error: reviewError } = await supabase.from('reviews').insert({
      booking_id: booking.id,
      athlete_id: booking.athlete_id,
      buyer_id: userId,
      rating: reviewRating,
      comment: reviewComment.trim() || null,
    });
    setIsSubmittingReview(false);
    if (reviewError) {
      setError(reviewError.message);
      return;
    }
    setReviewingBookingId(null);
    await load();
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
      data={bookings}
      keyExtractor={(item) => item.id}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
      ListHeaderComponent={<Text style={styles.title}>Bookings</Text>}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text>{error ?? 'No bookings yet.'}</Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {item.isBuyer ? `Call with ${item.counterpartyName}` : `Booked by ${item.counterpartyName}`}
          </Text>
          <Text style={styles.cardDetail}>
            {new Date(item.scheduled_start).toLocaleString('en-GB', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>
          <Text style={styles.cardDetail}>£{item.price_paid_gbp}</Text>
          <Text style={[styles.status, statusStyle(item.status)]}>{STATUS_LABELS[item.status]}</Text>
          {item.google_meet_link && <Text style={styles.cardDetail}>{item.google_meet_link}</Text>}

          {item.isBuyer && item.status === 'pending_payment' && (
            <Pressable
              style={styles.cancelButton}
              onPress={() => onCancel(item.id)}
              disabled={cancellingId === item.id}>
              {cancellingId === item.id ? (
                <ActivityIndicator size="small" />
              ) : (
                <Text style={styles.cancelButtonText}>Cancel</Text>
              )}
            </Pressable>
          )}

          {item.status === 'confirmed' && (
            <Pressable
              style={styles.cancelButton}
              onPress={() => onRefund(item.id)}
              disabled={refundingId === item.id}>
              {refundingId === item.id ? (
                <ActivityIndicator size="small" />
              ) : (
                <Text style={styles.cancelButtonText}>Cancel & refund</Text>
              )}
            </Pressable>
          )}

          {item.isBuyer &&
            item.status === 'confirmed' &&
            new Date(item.scheduled_end) < new Date() &&
            (item.review ? (
              <View style={styles.reviewGiven}>
                <Text style={styles.reviewGivenLabel}>Your review</Text>
                <StarRatingDisplay rating={item.review.rating} size={14} />
                {item.review.comment && <Text style={styles.cardDetail}>{item.review.comment}</Text>}
              </View>
            ) : reviewingBookingId === item.id ? (
              <View style={styles.reviewForm}>
                <StarRatingInput value={reviewRating} onChange={setReviewRating} />
                <TextInput
                  style={styles.reviewInput}
                  placeholder="Add a comment (optional)"
                  value={reviewComment}
                  onChangeText={setReviewComment}
                  multiline
                />
                <View style={styles.reviewFormActions}>
                  <Pressable
                    style={styles.reviewCancelButton}
                    onPress={() => setReviewingBookingId(null)}>
                    <Text>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={styles.reviewSubmitButton}
                    onPress={() => submitReview(item)}
                    disabled={isSubmittingReview}>
                    {isSubmittingReview ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.cancelButtonText}>Submit review</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable style={styles.reviewPromptButton} onPress={() => startReview(item.id)}>
                <Text style={styles.reviewPromptButtonText}>Leave a review</Text>
              </Pressable>
            ))}
        </View>
      )}
    />
  );
}

function statusStyle(status: Booking['status']) {
  switch (status) {
    case 'confirmed':
    case 'completed':
      return styles.statusGood;
    case 'cancelled':
    case 'refunded':
      return styles.statusMuted;
    default:
      return styles.statusPending;
  }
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
  card: {
    padding: 14,
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 14,
    gap: 4,
    marginBottom: 12,
    ...CardShadow,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  cardDetail: {
    opacity: 0.7,
  },
  status: {
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
    marginTop: 4,
  },
  statusPending: {
    color: '#b45309',
  },
  statusGood: {
    color: Brand.success,
  },
  statusMuted: {
    opacity: 0.5,
  },
  cancelButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: Brand.danger,
  },
  cancelButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  reviewGiven: {
    marginTop: 8,
    gap: 4,
  },
  reviewGivenLabel: {
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
    opacity: 0.7,
  },
  reviewPromptButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Brand.primary,
  },
  reviewPromptButtonText: {
    color: Brand.primary,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  reviewForm: {
    marginTop: 8,
    gap: 8,
  },
  reviewInput: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 60,
    textAlignVertical: 'top',
  },
  reviewFormActions: {
    flexDirection: 'row',
    gap: 8,
  },
  reviewCancelButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Brand.border,
  },
  reviewSubmitButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: Brand.primary,
  },
});

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry, MinorSafeguardingMeasure } from '@/types/database';

const SLOT_HOURS = [9, 13, 17];
const SLOT_DAYS_AHEAD = 7;

function generateSlots() {
  const slots: { date: Date; label: string }[] = [];
  const now = new Date();
  for (let d = 1; d <= SLOT_DAYS_AHEAD; d++) {
    for (const hour of SLOT_HOURS) {
      const date = new Date(now);
      date.setDate(date.getDate() + d);
      date.setHours(hour, 0, 0, 0);
      slots.push({
        date,
        label: date.toLocaleString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    }
  }
  return slots;
}

export default function BookAthleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();

  const [athlete, setAthlete] = useState<AthleteDirectoryEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<Date | null>(null);
  const [safeguardingMeasure, setSafeguardingMeasure] = useState<MinorSafeguardingMeasure | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const slots = useMemo(generateSlots, []);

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

  const onConfirm = async () => {
    if (!athlete || !session) return;
    if (!selectedSlot) {
      setError('Choose a time slot.');
      return;
    }
    if (athlete.is_minor && !safeguardingMeasure) {
      setError('Select a safeguarding option for this junior athlete.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const scheduledEnd = new Date(selectedSlot.getTime() + 60 * 60 * 1000);
    const { error: insertError } = await supabase.from('bookings').insert({
      athlete_id: athlete.id,
      buyer_id: session.user.id,
      scheduled_start: selectedSlot.toISOString(),
      scheduled_end: scheduledEnd.toISOString(),
      price_paid_gbp: athlete.hourly_rate_gbp,
      minor_safeguarding_measure: athlete.is_minor ? safeguardingMeasure : null,
    });

    setIsSubmitting(false);

    if (insertError) {
      if (insertError.code === '23505') {
        setError('That time slot was just booked by someone else. Pick another.');
      } else {
        setError(insertError.message);
      }
      return;
    }

    setSuccess(true);
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!athlete) {
    return (
      <View style={styles.centered}>
        <Text>{error ?? 'Athlete not found.'}</Text>
      </View>
    );
  }

  if (success) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Booking requested</Text>
        <Text style={styles.successText}>
          Your call with {athlete.full_name} is pending payment (payment isn&apos;t wired up yet).
        </Text>
        <Pressable style={styles.confirmButton} onPress={() => router.replace('/')}>
          <Text style={styles.confirmButtonText}>Back to Browse</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Book {athlete.full_name}</Text>
      <Text style={styles.rate}>£{athlete.hourly_rate_gbp} for 1 hour</Text>

      <Text style={styles.sectionTitle}>Choose a time</Text>
      <View style={styles.slotList}>
        {slots.map((slot) => {
          const isSelected = selectedSlot?.getTime() === slot.date.getTime();
          return (
            <Pressable
              key={slot.date.toISOString()}
              style={[styles.slot, isSelected && styles.slotSelected]}
              onPress={() => setSelectedSlot(slot.date)}>
              <Text style={isSelected ? styles.slotTextSelected : undefined}>{slot.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {athlete.is_minor && (
        <View style={styles.safeguarding}>
          <Text style={styles.sectionTitle}>Junior athlete safeguarding</Text>
          <Text style={styles.safeguardingHint}>
            This athlete is under 18. Choose how the call will be safeguarded.
          </Text>
          <Pressable
            style={[
              styles.safeguardingOption,
              safeguardingMeasure === 'guardian_present' && styles.slotSelected,
            ]}
            onPress={() => setSafeguardingMeasure('guardian_present')}>
            <Text
              style={safeguardingMeasure === 'guardian_present' ? styles.slotTextSelected : undefined}>
              A parent/guardian will be present on the call
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.safeguardingOption,
              safeguardingMeasure === 'call_recorded' && styles.slotSelected,
            ]}
            onPress={() => setSafeguardingMeasure('call_recorded')}>
            <Text style={safeguardingMeasure === 'call_recorded' ? styles.slotTextSelected : undefined}>
              The call will be recorded
            </Text>
          </Pressable>
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        style={[styles.confirmButton, isSubmitting && styles.confirmButtonDisabled]}
        onPress={onConfirm}
        disabled={isSubmitting}>
        {isSubmitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.confirmButtonText}>Confirm booking</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  container: {
    padding: 24,
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  rate: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2f95dc',
    marginBottom: 12,
  },
  sectionTitle: {
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 8,
  },
  slotList: {
    gap: 8,
  },
  slot: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  slotSelected: {
    borderColor: '#2f95dc',
    backgroundColor: 'rgba(47,149,220,0.1)',
  },
  slotTextSelected: {
    color: '#2f95dc',
    fontWeight: '600',
  },
  safeguarding: {
    marginTop: 8,
    gap: 8,
  },
  safeguardingHint: {
    opacity: 0.7,
    marginBottom: 4,
  },
  safeguardingOption: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  error: {
    color: '#dc2626',
    marginTop: 12,
  },
  confirmButton: {
    backgroundColor: '#2f95dc',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  confirmButtonDisabled: {
    opacity: 0.6,
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  successText: {
    textAlign: 'center',
    marginBottom: 12,
  },
});

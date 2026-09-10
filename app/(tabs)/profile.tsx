import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Header } from '@/components/ui/Header';
import { TextField } from '@/components/ui/TextField';
import { Colors, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';
import { getFunctionErrorMessage } from '@/lib/functionsError';
import { supabase } from '@/lib/supabase';

export default function AthleteProfileScreen() {
  const { session } = useAuth();
  const userId = session!.user.id;

  const [isLoading, setIsLoading] = useState(true);
  const [sport, setSport] = useState('');
  const [bio, setBio] = useState('');
  const [achievementsText, setAchievementsText] = useState('');
  const [hourlyRateText, setHourlyRateText] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [stripeAccountId, setStripeAccountId] = useState<string | null>(null);
  const [stripeOnboardingComplete, setStripeOnboardingComplete] = useState(false);

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isStripeLoading, setIsStripeLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [stripeError, setStripeError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('athlete_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError(fetchError.message);
        } else if (data) {
          setSport(data.sport);
          setBio(data.bio ?? '');
          setAchievementsText(data.achievements.join(', '));
          setHourlyRateText(String(data.hourly_rate_gbp));
          setPhotoUrl(data.photo_url);
          setStripeAccountId(data.stripe_connect_account_id);
          setStripeOnboardingComplete(data.stripe_onboarding_complete);
        }
        setIsLoading(false);
      });
  }, [userId]);

  const checkStripeStatus = async (returnUrl: string) => {
    const { data, error: invokeError } = await supabase.functions.invoke(
      'stripe-connect-onboarding',
      { body: { returnUrl, refreshUrl: returnUrl } }
    );
    if (invokeError) throw invokeError;
    return data as { onboarded: boolean; url?: string };
  };

  const onSetUpPayouts = async () => {
    setStripeError(null);
    setIsStripeLoading(true);
    try {
      const returnUrl = Linking.createURL('/profile');
      const first = await checkStripeStatus(returnUrl);

      if (first.onboarded) {
        setStripeOnboardingComplete(true);
        return;
      }
      if (!first.url) return;

      await WebBrowser.openAuthSessionAsync(first.url, returnUrl);

      // The account link only proves they went through the flow, not that
      // Stripe finished verifying them -- re-check the real status.
      const after = await checkStripeStatus(returnUrl);
      setStripeOnboardingComplete(after.onboarded);
    } catch (e) {
      setStripeError(await getFunctionErrorMessage(e, 'Could not start Stripe onboarding.'));
    } finally {
      setIsStripeLoading(false);
    }
  };

  const pickAndUploadPhoto = async () => {
    setError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo library permission is required to set a profile photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled) return;

    const asset = result.assets[0];
    setIsUploadingPhoto(true);
    try {
      const arrayBuffer = await fetch(asset.uri).then((res) => res.arrayBuffer());
      const mimeType = asset.mimeType ?? 'image/jpeg';
      // Deriving this from asset.uri breaks on web: ImagePicker returns a
      // blob: URL there (no real file extension), unlike native's file://
      // path. The MIME type is reliable on both platforms.
      const fileExt = mimeType.split('/').pop()?.toLowerCase() ?? 'jpg';
      const path = `${userId}/photo.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('athlete-photos')
        .upload(path, arrayBuffer, {
          contentType: mimeType,
          upsert: true,
        });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('athlete-photos').getPublicUrl(path);
      setPhotoUrl(data.publicUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Photo upload failed');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const onSave = async () => {
    setError(null);
    setSavedMessage(null);

    const achievements = achievementsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const hourlyRate = Number(hourlyRateText);

    if (!sport.trim()) {
      setError('Sport is required.');
      return;
    }
    if (!Number.isFinite(hourlyRate) || hourlyRate < 0) {
      setError('Enter a valid hourly rate.');
      return;
    }

    setIsSaving(true);
    try {
      const { error: upsertError } = await supabase.from('athlete_profiles').upsert({
        id: userId,
        sport: sport.trim(),
        bio: bio.trim() || null,
        achievements,
        hourly_rate_gbp: hourlyRate,
        photo_url: photoUrl,
      });
      if (upsertError) throw upsertError;
      setSavedMessage('Profile saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save profile.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={Colors.gold} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Header title="My Profile" />

      <Pressable onPress={pickAndUploadPhoto} style={styles.photoPicker}>
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} style={styles.photo} />
        ) : (
          <View style={styles.photoPlaceholder}>
            <Text style={styles.photoPlaceholderText}>Add photo</Text>
          </View>
        )}
        {isUploadingPhoto && (
          <View style={[StyleSheet.absoluteFill, styles.photoOverlay]}>
            <ActivityIndicator color={Colors.textPrimary} />
          </View>
        )}
      </Pressable>

      <View style={styles.form}>
        <TextField placeholder="Sport (e.g. Marathon)" value={sport} onChangeText={setSport} />
        <TextField
          style={styles.multiline}
          placeholder="Bio"
          value={bio}
          onChangeText={setBio}
          multiline
        />
        <TextField
          placeholder="Achievements (comma separated)"
          value={achievementsText}
          onChangeText={setAchievementsText}
        />
        <TextField
          placeholder="Hourly rate (GBP)"
          value={hourlyRateText}
          onChangeText={setHourlyRateText}
          keyboardType="decimal-pad"
        />

        {error && <Text style={styles.error}>{error}</Text>}
        {savedMessage && <Text style={styles.saved}>{savedMessage}</Text>}

        <Button
          label="Save"
          onPress={onSave}
          loading={isSaving}
          disabled={isSaving || isUploadingPhoto}
        />
      </View>

      <View style={styles.payoutsSection}>
        <Text style={styles.sectionTitle}>Payouts</Text>
        {stripeOnboardingComplete ? (
          <Text style={styles.saved}>Stripe payouts are set up.</Text>
        ) : (
          <>
            <Text style={styles.payoutsHint}>
              {stripeAccountId
                ? 'Your Stripe setup is incomplete. Finish it to start accepting bookings.'
                : 'Set up Stripe to receive payment for your calls.'}
            </Text>
            {stripeError && <Text style={styles.error}>{stripeError}</Text>}
            <Button
              label={stripeAccountId ? 'Continue Stripe setup' : 'Set up payouts with Stripe'}
              variant="outline"
              onPress={onSetUpPayouts}
              loading={isStripeLoading}
              disabled={isStripeLoading}
            />
          </>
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
  container: {
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
  },
  photoPicker: {
    alignSelf: 'center',
    marginVertical: Spacing.md,
  },
  photo: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  photoPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPlaceholderText: {
    fontFamily: Typography.body,
    color: Colors.textSecondary,
  },
  photoOverlay: {
    borderRadius: 60,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: {
    gap: Spacing.md,
  },
  multiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  error: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.danger,
  },
  saved: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.success,
  },
  payoutsSection: {
    marginTop: Spacing.md,
    paddingTop: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.sm,
  },
  sectionTitle: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.h3,
    color: Colors.textPrimary,
  },
  payoutsHint: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
  },
});

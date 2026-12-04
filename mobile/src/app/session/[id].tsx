import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, AppScreen, Notice, Wordmark } from '@/components/common';
import { deviceDateTimeLabel, getSession, listAvailableSlots, localDateKey, londonDateLabel, deviceTimeLabel, money } from '@/lib/directory';
import type { SessionType, Slot, Athlete } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { openReppdPath } from '@/lib/web';
import { colors, spacing } from '@/theme';
import { isUnder16, isValidBirthDate } from '@/lib/age';

function londonToday() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = (key: string) => parts.find((part) => part.type === key)?.value || '';
  return new Date(Date.UTC(Number(value('year')), Number(value('month')) - 1, Number(value('day')), 12));
}

function newRequestKey() {
  // UUID v4 format is required by the authenticated reservation endpoint.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const value = Math.floor(Math.random() * 16);
    return (character === 'x' ? value : (value & 0x3) | 0x8).toString(16);
  });
}

export default function SessionTimesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [session, setSession] = useState<SessionType | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'missing'>('loading');
  const [step, setStep] = useState<'choose' | 'review'>('choose');
  const [busy, setBusy] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [minorSupervisionConfirmed, setMinorSupervisionConfirmed] = useState(false);
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [nameComplete, setNameComplete] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const requestAttempt = useRef<{ startsAt: string; key: string } | null>(null);
  const today = useMemo(londonToday, []);
  const dates = useMemo(() => Array.from({ length: 7 }, (_, index) => { const date = new Date(today); date.setUTCDate(today.getUTCDate() + weekOffset + index); return date; }), [today, weekOffset]);
  const startDate = localDateKey(dates[0]);
  const effectiveBirthDate = birthDate || '';
  const under16 = isUnder16(effectiveBirthDate);
  const birthDateValid = isValidBirthDate(effectiveBirthDate);
  const profileComplete = profileLoaded && nameComplete && birthDateValid;
  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const result = await getSession(id);
      if (!result) { setStatus('missing'); return; }
      setAthlete(result.athlete); setSession(result.session);
      setSlots(await listAvailableSlots(id, startDate)); setStatus('ready');
    } catch { setStatus('error'); }
  }, [id, startDate]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    let active = true;
    if (!user) { setBirthDate(null); setNameComplete(false); setProfileLoaded(false); return () => { active = false; }; }
    setProfileLoaded(false);
    void supabase.from('members').select('full_name,date_of_birth').eq('id', user.id).maybeSingle().then(({ data, error }) => {
      if (active) {
        setBirthDate(!error ? data?.date_of_birth || null : null);
        setNameComplete(!error && !!data?.full_name?.trim());
        setProfileLoaded(true);
      }
    });
    return () => { active = false; };
  }, [user?.id]);
  const selectedSlot = slots.find((slot) => slot.starts_at === selected);
  const daysWithSlots = useMemo(() => new Set(slots.map((slot) => localDateKey(new Date(slot.starts_at)))), [slots]);
  const daySlots = selectedDate ? slots.filter((slot) => localDateKey(new Date(slot.starts_at)) === selectedDate) : [];

  function chooseSlot(startsAt: string | null) {
    if (startsAt !== selected) requestAttempt.current = null;
    setSelected(startsAt);
  }

  function chooseDate(date: string) {
    if (date !== selectedDate) {
      setSelectedDate(date);
      chooseSlot(null);
    }
  }

  function changeWeek(offset: number) {
    setStatus('loading');
    setWeekOffset(offset);
    setSelectedDate(null);
    chooseSlot(null);
  }

  async function continueToBooking() {
    if (!session || !selectedSlot || !selected) return;
    if (!user) {
      router.push('/login');
      return;
    }
    if (!termsAccepted || !profileComplete || (under16 && !minorSupervisionConfirmed)) return;
    setBusy(true);
    setBookingError(null);
    try {
      const { data: authData, error: authError } = await supabase.auth.getSession();
      const accessToken = authData.session?.access_token;
      if (authError || !accessToken) {
        router.push('/login');
        return;
      }
      if (!requestAttempt.current || requestAttempt.current.startsAt !== selected) {
        requestAttempt.current = { startsAt: selected, key: newRequestKey() };
      }
      const siteUrl = (process.env.EXPO_PUBLIC_REPPD_SITE_URL || 'https://www.reppd.xyz').replace(/\/$/, '');
      const response = await fetch(`${siteUrl}/api/mobile/bookings`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.id,
          startsAt: selected,
          notes: '',
          expectedPricePence: session.price_pence,
          requestKey: requestAttempt.current.key,
          termsAccepted: true,
          minorSupervisionConfirmed: under16 && minorSupervisionConfirmed,
        }),
      });
      let payload: { bookingId?: unknown; error?: unknown; message?: unknown } = {};
      try { payload = await response.json(); } catch {}
      if (!response.ok) {
        const message = typeof payload.error === 'string' ? payload.error : typeof payload.message === 'string' ? payload.message : `Booking could not be created (HTTP ${response.status}). Please try again.`;
        throw new Error(message);
      }
      if (typeof payload.bookingId !== 'string' || !payload.bookingId) throw new Error('The booking service returned an unexpected response. Please try again.');
      router.push(`/payment/${payload.bookingId}`);
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : 'Booking could not be created. Please try again.');
    }
    finally { setBusy(false); }
  }

  return <AppScreen>
    <View style={styles.top}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}><Text style={styles.back}>← PROFILE</Text></Pressable><Wordmark /></View>
    {status === 'loading' && <Notice title="Finding available times" body="Checking this session’s live availability in London time." />}
    {status === 'error' && <Notice title="Availability unavailable" body="We couldn’t load this session or its available times. Check your connection and try again." action={<ActionButton title="TRY AGAIN" onPress={() => void load()} secondary />} />}
    {status === 'missing' && <Notice title="Session not found" body="This session is no longer available." action={<ActionButton title="BACK TO DISCOVER" onPress={() => router.replace('/(tabs)')} />} />}
    {status === 'ready' && athlete && session && <>
      <View style={styles.summary}>
        {athlete.image && <Image source={{ uri: athlete.image }} contentFit="cover" style={styles.avatar} />}
        <View style={styles.summaryText}><Text style={styles.name}>{athlete.name}</Text><Text style={styles.sessionName}>{session.title}</Text><Text style={styles.meta}>{session.minutes} MINUTES · {money(session.price_pence)}</Text></View>
      </View>
      {step === 'choose' && <>
      <Text style={styles.description}>{session.description}</Text>
      <Text accessibilityRole="header" style={styles.calendarHeading}>Select a day</Text>
      <Text style={styles.weekLabel}>{londonDateLabel(dates[0], { day: 'numeric', month: 'short' })} – {londonDateLabel(dates[6], { day: 'numeric', month: 'short' })}</Text>
      <View style={styles.weekNav}>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: weekOffset === 0 }} disabled={weekOffset === 0} onPress={() => changeWeek(weekOffset - 7)} style={styles.weekControl}>
          <Text style={weekOffset === 0 ? styles.weekDisabled : styles.weekText}>← Previous week</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: weekOffset === 49 }} disabled={weekOffset === 49} onPress={() => changeWeek(weekOffset + 7)} style={styles.weekControl}>
          <Text style={weekOffset === 49 ? styles.weekDisabled : styles.weekText}>Next week →</Text>
        </Pressable>
      </View>
      <View style={styles.days}>{dates.map((date) => {
        const key = localDateKey(date);
        const active = selectedDate === key;
        const available = daysWithSlots.has(key);
        return <Pressable key={key} disabled={!available} accessibilityRole="button" accessibilityState={{ selected: active, disabled: !available }} accessibilityLabel={londonDateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })} onPress={() => chooseDate(key)} style={[styles.day, active && styles.dayActive, !available && styles.dayDisabled]}>
          <Text style={[styles.dayName, active && styles.activeText]}>{londonDateLabel(date, { weekday: 'short' }).toUpperCase()}</Text><Text style={[styles.dayNum, active && styles.activeText]}>{londonDateLabel(date, { day: 'numeric' })}</Text>
        </Pressable>;
      })}</View>
      {slots.length === 0 ? <Notice title="No times available this week" body="Try another week or athlete." action={<ActionButton title="CHECK AGAIN" onPress={() => void load()} secondary />} /> : selectedDate ? <>
        <Text style={styles.label}>AVAILABLE TIMES · {londonDateLabel(new Date(`${selectedDate}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</Text>
        <View style={styles.times}>{daySlots.map((slot) => <Pressable key={slot.starts_at} accessibilityRole="button" accessibilityState={{ selected: selected === slot.starts_at }} onPress={() => chooseSlot(slot.starts_at)} style={[styles.time, selected === slot.starts_at && styles.timeActive]}><Text style={[styles.timeText, selected === slot.starts_at && styles.activeText]}>{deviceTimeLabel(slot.starts_at)}</Text></Pressable>)}</View>
      </> : <Notice title="Choose a day" body="Available days are outlined." />}
      <ActionButton title="REVIEW SESSION" onPress={() => setStep('review')} disabled={!selectedSlot} />
      <Text style={styles.note}>Calendar dates use London time. Times are shown in your device’s time zone.</Text>
      </>}
      {step === 'review' && selectedSlot && <>
        <Text style={styles.reviewTitle}>Your next conversation.</Text>
        <View style={styles.reviewCard}>
          <Text style={styles.reviewLabel}>SESSION</Text><Text style={styles.reviewValue}>{session.title}</Text>
          <Text style={styles.reviewLabel}>WITH</Text><Text style={styles.reviewValue}>{athlete.name}</Text>
          <Text style={styles.reviewLabel}>WHEN · DEVICE TIME</Text><Text style={styles.reviewValue}>{deviceDateTimeLabel(selectedSlot.starts_at)}</Text>
          <View style={styles.total}><Text style={styles.totalLabel}>TOTAL</Text><Text style={styles.totalPrice}>{money(session.price_pence)}</Text></View>
        </View>
        <Notice title="Before you book" body="Calls are not recorded or transcribed. AI notes are currently unavailable." />
        {user && !profileComplete && <Notice title={profileLoaded ? "Finish setting up your account" : "Checking your account"} body={profileLoaded ? "Add your name and date of birth before booking." : "Checking the account details needed to book."} action={profileLoaded ? <ActionButton title="ADD ACCOUNT DETAILS" onPress={() => router.push(`/complete-profile?next=${encodeURIComponent(`/session/${session.id}`)}`)} secondary /> : undefined} />}
        {under16 && <View style={styles.safetyNotice}><Text style={styles.safetyTitle}>YOU’RE UNDER 16</Text><Text style={styles.safetyText}>A parent must be with you for the entire call.</Text></View>}
        <View style={styles.policyLinks}>
          <Pressable accessibilityRole="link" onPress={() => void openReppdPath('/terms')}><Text style={styles.policyLink}>READ BOOKING TERMS ↗</Text></Pressable>
          <Pressable accessibilityRole="link" onPress={() => void openReppdPath('/privacy')}><Text style={styles.policyLink}>READ PRIVACY NOTICE ↗</Text></Pressable>
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: termsAccepted }} onPress={() => setTermsAccepted((value) => !value)} style={styles.consentRow}>
          <View style={[styles.checkbox, termsAccepted && styles.checkboxChecked]}><Text style={styles.checkmark}>{termsAccepted ? '✓' : ''}</Text></View>
          <Text style={styles.consentText}>I accept the REPPD booking terms.</Text>
        </Pressable>
        {under16 && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: minorSupervisionConfirmed }} onPress={() => setMinorSupervisionConfirmed((value) => !value)} style={[styles.consentRow, styles.parentConsent]}>
          <View style={[styles.checkbox, minorSupervisionConfirmed && styles.checkboxChecked]}><Text style={styles.checkmark}>{minorSupervisionConfirmed ? '✓' : ''}</Text></View>
          <Text style={styles.consentText}>I understand and confirm that a parent will be with me throughout the call.</Text>
        </Pressable>}
        {authLoading ? <Notice title="Checking your account" body="Please wait while we confirm your sign-in." /> : !user ? <Notice title="Sign in to book" body="A REPPD account is required to reserve this session." action={<><ActionButton title="LOG IN" onPress={() => router.push('/login')} /><ActionButton title="CREATE AN ACCOUNT" onPress={() => router.push('/signup')} secondary /></>} /> : null}
        {bookingError && <Notice title="Booking unavailable" body={bookingError} />}
        <ActionButton title={busy ? 'CREATING YOUR BOOKING…' : 'CONTINUE TO PAYMENT'} onPress={() => void continueToBooking()} busy={busy} disabled={authLoading || !user || !profileComplete || !termsAccepted || (under16 && !minorSupervisionConfirmed)} />
        <ActionButton title="CHANGE TIME" onPress={() => setStep('choose')} secondary disabled={busy} />
      </>}
    </>}
  </AppScreen>;
}

const styles = StyleSheet.create({ top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, back: { color: colors.ink, fontSize: 10, letterSpacing: 0.8, fontWeight: '900' }, summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md }, avatar: { width: 66, height: 66, backgroundColor: colors.line }, summaryText: { gap: 4 }, name: { color: colors.ink, fontSize: 17, fontWeight: '900' }, sessionName: { color: colors.ink, fontSize: 14 }, meta: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 }, description: { color: colors.muted, fontSize: 14, lineHeight: 21 }, label: { color: colors.ink, fontSize: 10, fontWeight: '900', letterSpacing: 0.9 }, calendarHeading: { color: colors.ink, fontSize: 20, fontWeight: '800', textAlign: 'center' }, weekLabel: { color: colors.muted, fontSize: 14, textAlign: 'center' }, weekNav: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }, weekControl: { minHeight: 44, justifyContent: 'center', flexShrink: 1 }, weekText: { color: colors.ink, fontSize: 13, fontWeight: '700' }, weekDisabled: { color: colors.muted, fontSize: 13 }, days: { flexDirection: 'row', gap: 4 }, day: { borderWidth: 1, borderColor: colors.accent, borderRadius: 12, flex: 1, minHeight: 70, justifyContent: 'center', alignItems: 'center', gap: 5 }, dayActive: { backgroundColor: colors.ink, borderColor: colors.ink }, dayDisabled: { borderColor: 'transparent', backgroundColor: colors.surface }, dayName: { color: colors.muted, fontSize: 10, fontWeight: '800' }, dayNum: { color: colors.ink, fontSize: 18, fontWeight: '900' }, activeText: { color: colors.paper }, times: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, time: { borderWidth: 1, borderColor: colors.line, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minWidth: 82, alignItems: 'center' }, timeActive: { borderColor: colors.ink, backgroundColor: colors.ink }, timeText: { color: colors.ink, fontWeight: '800' }, note: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' }, reviewTitle: { color: colors.ink, fontSize: 32, lineHeight: 34, letterSpacing: -1, fontWeight: '900' }, reviewCard: { padding: spacing.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: spacing.sm }, reviewLabel: { color: colors.muted, fontSize: 9, letterSpacing: 0.9, fontWeight: '900' }, reviewValue: { color: colors.ink, fontSize: 16, lineHeight: 22, fontWeight: '700', marginBottom: spacing.sm }, total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.line, paddingTop: spacing.md }, totalLabel: { color: colors.ink, fontSize: 11, letterSpacing: 1, fontWeight: '900' }, totalPrice: { color: colors.accent, fontSize: 24, fontWeight: '900' }, safetyNotice: { gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface }, safetyTitle: { color: colors.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1 }, safetyText: { color: colors.ink, fontSize: 15, lineHeight: 21, fontWeight: '900' }, consentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs }, parentConsent: { padding: spacing.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, policyLinks: { flexDirection: 'row', gap: spacing.md }, policyLink: { color: colors.accent, fontSize: 10, fontWeight: '900', letterSpacing: 0.4 }, checkbox: { width: 22, height: 22, borderWidth: 1, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' }, checkboxChecked: { backgroundColor: colors.ink }, checkmark: { color: colors.paper, fontSize: 15, fontWeight: '900' }, consentText: { flex: 1, color: colors.ink, fontSize: 13, lineHeight: 19 } });

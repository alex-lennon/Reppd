import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice } from '@/components/common';
import { BookingHelp } from '@/components/account/booking-help';
import { bookingPaymentMessage, callAccess, getBookingDetail, type BookingDetail } from '@/lib/bookings';
import { bookingCalendarEvent, type BookingCalendarEvent } from '@/lib/booking-calendar';
import { openBookingCalendar, supportsBookingCalendar } from '@/lib/open-booking-calendar';
import { canContinueBookingPayment } from '@/lib/booking-payment-eligibility';
import { cancellationRefund } from '@/lib/booking-refund-policy';
import { openReppdPath } from '@/lib/web';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

const currency = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const dateTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const money = (pence: number) => currency.format(pence / 100);
const localTime = (value: string | number) => {
  const timestamp = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(timestamp) ? dateTime.format(timestamp) : 'Date unavailable';
};

function CalendarButton({ event, openWebsite }: { event: BookingCalendarEvent; openWebsite: () => void }) {
  const opening = useRef(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'saved' | 'failed'>();
  const webButton = <ActionButton title="Add to calendar on website" secondary onPress={openWebsite} />;

  if (!supportsBookingCalendar) return webButton;
  return <>
    <ActionButton title="Add to calendar" secondary busy={busy} onPress={() => {
      if (opening.current) return;
      opening.current = true;
      setBusy(true);
      setState(undefined);
      void openBookingCalendar(event)
        .then(saved => { if (saved) setState('saved'); })
        .catch(() => setState('failed'))
        .finally(() => { opening.current = false; setBusy(false); });
    }} />
    {state === 'saved' && <Text accessibilityLiveRegion="polite" style={styles.body}>Added to your calendar.</Text>}
    {state === 'failed' && <>
      <Text accessibilityRole="alert" style={styles.body}>Could not open your calendar. Try again or use the website.</Text>
      {webButton}
    </>}
  </>;
}

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const [result, setResult] = useState<{ id: string; userId: string; booking: BookingDetail | null; failed: boolean }>();
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [webError, setWebError] = useState(false);
  const [openedWeb, setOpenedWeb] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!id || !userId) return;
    setResult(undefined);
    getBookingDetail(userId, id).then(
      ({ data, error }) => { if (active) setResult({ id, userId, booking: data, failed: !!error }); },
      () => { if (active) setResult({ id, userId, booking: null, failed: true }); },
    );
    return () => { active = false; };
  }, [id, userId, retry]));

  useEffect(() => {
    const updateClock = () => setNow(Date.now());
    const timer = setInterval(updateClock, 15_000);
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') { updateClock(); setRetry(value => value + 1); }
    });
    return () => { clearInterval(timer); appState.remove(); };
  }, []);

  useEffect(() => { setOpenedWeb(false); setWebError(false); }, [id, userId]);

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace('/bookings');
  }

  function open(path: string) {
    setOpenedWeb(true);
    setWebError(false);
    void openReppdPath(path).catch(() => setWebError(true));
  }

  const current = result?.id === id && result.userId === userId ? result : undefined;
  const booking = current?.booking;

  return <AppScreen>
    <ActionButton title="Back to bookings" secondary onPress={back} />
    <Text accessibilityRole="header" style={styles.heading}>Booking details</Text>
    {authLoading || (user && id && !current) ? <ActivityIndicator accessibilityLabel="Loading booking" color={colors.accent} /> : !user ? (
      <Notice title="Sign in to view this booking" body="Only the participants can see the details." action={<ActionButton title="Log in" onPress={() => router.push('/login')} />} />
    ) : !booking ? (
      <Notice title={current?.failed ? 'Could not load booking' : 'Booking not available'} body={current?.failed ? 'Check your connection and try again.' : 'This booking may have been removed or may not belong to this account.'} action={current?.failed ? <ActionButton title="Try again" secondary onPress={() => setRetry(value => value + 1)} /> : undefined} />
    ) : (() => {
      const isRunner = booking.runner_id === userId;
      const bookingPath = `/bookings/${encodeURIComponent(booking.id)}`;
      const upcoming = Date.parse(booking.starts_at) > now;
      const canManage = upcoming && ['requested', 'confirmed'].includes(booking.status);
      const canReschedule = upcoming && booking.status === 'confirmed' && booking.payment_status === 'paid';
      const refund = canManage && isRunner && booking.payment_status === 'paid' && Number.isFinite(Date.parse(booking.created_at))
        ? cancellationRefund({ initiatedByAthlete: false, startsAt: booking.starts_at, bookedAt: booking.created_at, now: new Date(now), pricePence: booking.price_pence })
        : null;
      const call = callAccess(booking, now);
      const event = bookingCalendarEvent(booking, user.id);
      return <>
        <View style={styles.panel}>
          <Eyebrow>{booking.status.replaceAll('_', ' ')}</Eyebrow>
          <Text style={styles.title}>{booking.title || 'REPPD session'}</Text>
          <Text style={styles.body}>{isRunner ? 'With ' + (booking.athlete_name || 'your athlete') : 'Booked by ' + (booking.runner_name || 'your runner')}</Text>
          <Text style={styles.body}>{localTime(booking.starts_at)}</Text>
          <Text style={styles.body}>Ends {localTime(booking.ends_at)}</Text>
        </View>
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.title}>Payment and refunds</Text>
          <Text style={styles.body}>{money(booking.price_pence)} · {bookingPaymentMessage(booking.payment_status, booking.status)}</Text>
          {booking.refunded_amount_pence != null && <Text style={styles.body}>{booking.refunded_amount_pence > 0
            ? `Refund issued: ${money(booking.refunded_amount_pence)}`
            : 'No refund was due.'}</Text>}
          {canManage && (isRunner ? <>
            <Text style={styles.body}>Cancel within one hour of booking or at least 24 hours before the session for a full refund. Otherwise, the athlete receives up to £10 of the amount paid.</Text>
            {refund && <Text style={styles.body}>Estimated refund if you cancel now: {money(refund.amountPence)}{refund.cancellationFeePence > 0 ? ` · ${money(refund.cancellationFeePence)} paid to the athlete.` : '.'}</Text>}
          </> : <Text style={styles.body}>If you cancel or decline, the runner gets a full refund of any payment.</Text>)}
          {canContinueBookingPayment(booking, user.id, now) && <ActionButton title="Pay securely" onPress={() => router.push(`/payment/${booking.id}`)} />}
        </View>
        {canManage && <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.title}>Manage booking</Text>
          {canReschedule && booking.reschedule_requested_by && booking.reschedule_starts_at && (
            <Text style={styles.body}>{booking.reschedule_requested_by === userId ? 'Your time change is awaiting a response: ' : 'A new time has been proposed: '}{localTime(booking.reschedule_starts_at)}</Text>
          )}
          <ActionButton title={canReschedule ? 'Reschedule or cancel on website' : 'Cancel on website'} onPress={() => open(`${bookingPath}/manage`)} />
          {!isRunner && booking.status === 'requested' && <ActionButton title="Confirm or decline on website" secondary onPress={() => open('/bookings')} />}
        </View>}
        {booking.status === 'confirmed' && <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.title}>Joining the call</Text>
          {call.state === 'soon' && <Text style={styles.body}>Join from {localTime(call.opensAt)}.</Text>}
          {call.state === 'ended' && <Text style={styles.body}>This session has ended.</Text>}
          {call.state === 'ready' && <ActionButton title="Join private video call" onPress={() => open(`/video/${encodeURIComponent(booking.id)}`)} />}
          {event && <CalendarButton key={`${booking.id}:${user.id}:${event.startDate}`} event={event} openWebsite={() => open(`${bookingPath}/calendar`)} />}
        </View>}
        {!!booking.notes && <Notice title="Booking notes" body={booking.notes} />}
        {booking.summary_status === 'ready' && <ActionButton title="View call summary on website" secondary onPress={() => open(`/calls/${encodeURIComponent(booking.id)}/summary`)} />}
        {booking.summary_status === 'processing' && <Text style={styles.body}>Call notes are being prepared.</Text>}
        {booking.summary_status === 'failed' && <Text style={styles.body}>Call notes are unavailable. Contact support if you need help.</Text>}
        <BookingHelp key={`${booking.id}:${user.id}`} booking={booking} userId={user.id} now={now} />
        {webError && <Text accessibilityRole="alert" style={styles.body}>Could not open the website. Try again.</Text>}
        {openedWeb && <>
          <Text style={styles.body}>If the website asks you to sign in, sign in there, then reopen the link here or find the booking on the web.</Text>
          <ActionButton title="Log in to web bookings" secondary onPress={() => open('/login?next=%2Fbookings')} />
        </>}
      </>;
    })()}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  panel: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, padding: spacing.lg, gap: spacing.md, borderRadius: 18 },
  title: { color: colors.ink, fontSize: 21, fontWeight: '800' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
});

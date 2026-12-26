import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Eyebrow, Notice } from '@/components/common';
import { bookingPaymentMessage } from '@/lib/bookings';
import type { BookingRecord } from '@/lib/bookings';
import { colors, spacing } from '@/theme';

function dateLabel(value: string) {
  if (!Number.isFinite(Date.parse(value))) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

function priceLabel(pence: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: pence % 100 ? 2 : 0 }).format(pence / 100);
}

export function PaymentStatus({ booking, loading, awaitingConfirmation = false, retrying = false, error = '', canPay = false, onRefresh, onRetry, onBookings }: {
  booking: BookingRecord | null;
  loading: boolean;
  awaitingConfirmation?: boolean;
  retrying?: boolean;
  error?: string;
  canPay?: boolean;
  onRefresh: () => void;
  onRetry: () => void;
  onBookings: () => void;
}) {
  if (!booking) return loading
    ? <View style={styles.loading}><ActivityIndicator color={colors.accent} /><Text style={styles.loadingText}>Checking your payment status…</Text></View>
    : <Notice title="Booking unavailable" body={error || 'We could not find this booking in your account. Refresh or return to your bookings.'} action={<ActionButton title="REFRESH STATUS" onPress={onRefresh} secondary />} />;

  const payment = booking.payment_status;
  if (['cancelled', 'declined'].includes(booking.status)) return <View style={styles.content}>
    <Eyebrow>{booking.status.toUpperCase()}</Eyebrow><Text style={styles.heading}>This booking is no longer active.</Text>
    <Text style={styles.copy}>{bookingPaymentMessage(payment,booking.status)}</Text>
    <BookingSummary booking={booking} />
    <ActionButton title="VIEW MY BOOKINGS" onPress={onBookings} />
    <ActionButton title={loading ? 'REFRESHING…' : 'CHECK PAYMENT STATUS'} onPress={onRefresh} disabled={loading} secondary />
  </View>;

  if (payment === 'not_required' && booking.status === 'confirmed' && booking.price_pence === 0) return <View style={styles.content}>
    <Eyebrow>FREE SESSION</Eyebrow><Text style={styles.heading}>You’re booked in.</Text>
    <Text style={styles.copy}>No payment is due for this reservation.</Text>
    <BookingSummary booking={booking} />
    <ActionButton title="VIEW MY BOOKINGS" onPress={onBookings} />
  </View>;

  if (payment === 'paid' && booking.status === 'confirmed') return <View style={styles.content}>
    <Eyebrow>PAYMENT CONFIRMED</Eyebrow><Text style={styles.heading}>You’re booked in.</Text>
    <Text style={styles.copy}>Your payment was received securely and your reservation is confirmed.</Text>
    <BookingSummary booking={booking} />
    <ActionButton title="VIEW MY BOOKINGS" onPress={onBookings} />
  </View>;

  if (payment === 'refunded' || payment === 'refund_pending' || payment === 'refund_failed') {
    const detail = payment === 'refunded' ? 'This reservation was cancelled and your payment was refunded.' : payment === 'refund_pending' ? 'This reservation was cancelled. Your refund is being processed.' : 'This reservation was cancelled, but the refund did not complete. Contact REPPD support for help.';
    return <View style={styles.content}><Eyebrow>{payment.replaceAll('_', ' ').toUpperCase()}</Eyebrow><Text style={styles.heading}>Payment update.</Text><Text style={styles.copy}>{detail}</Text><BookingSummary booking={booking} /><ActionButton title="VIEW MY BOOKINGS" onPress={onBookings} /></View>;
  }

  if (awaitingConfirmation) return <View style={styles.content}>
    <Eyebrow>PAYMENT SUBMITTED</Eyebrow><Text style={styles.heading}>Confirming your payment.</Text>
    <Text style={styles.copy}>Your secure payment form completed. REPPD is waiting for the payment confirmation from Stripe. This screen will update when your booking record confirms it.</Text>
    <BookingSummary booking={booking} />
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <ActionButton title={loading ? 'REFRESHING…' : 'CHECK PAYMENT STATUS'} onPress={onRefresh} disabled={loading} secondary />
    <Text style={styles.footnote}>Your booking will show as paid only after REPPD receives the payment confirmation.</Text>
  </View>;

  if (!canPay) return <View style={styles.content}>
    <Eyebrow>PAYMENT STATUS</Eyebrow><Text style={styles.heading}>This booking cannot accept payment now.</Text>
    <Text style={styles.copy}>{bookingPaymentMessage(payment, booking.status)} Check your booking for its latest status.</Text>
    <BookingSummary booking={booking} />
    <ActionButton title="VIEW MY BOOKINGS" onPress={onBookings} />
    <ActionButton title={loading ? 'REFRESHING…' : 'CHECK PAYMENT STATUS'} onPress={onRefresh} disabled={loading} secondary />
  </View>;

  const failed = payment === 'failed';
  return <View style={styles.content}>
    <Eyebrow>{failed ? 'PAYMENT NOT COMPLETED' : 'CONFIRMING PAYMENT'}</Eyebrow>
    <Text style={styles.heading}>{failed ? 'Payment didn’t go through.' : 'Checking your payment.'}</Text>
    <Text style={styles.copy}>{failed ? 'Your reservation is still here. Reopen Stripe’s secure payment sheet and try again.' : 'Stripe is finishing its confirmation. This screen will refresh from your REPPD account; it won’t mark the payment as paid itself.'}</Text>
    <BookingSummary booking={booking} />
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <ActionButton title={retrying ? 'OPENING STRIPE…' : failed ? 'RETRY PAYMENT' : 'CONTINUE TO PAYMENT'} onPress={onRetry} busy={retrying} disabled={loading} />
    <ActionButton title={loading ? 'REFRESHING…' : 'CHECK PAYMENT STATUS'} onPress={onRefresh} disabled={loading} secondary />
    <Text style={styles.footnote}>Payment status comes from your authenticated REPPD booking record.</Text>
  </View>;
}

function BookingSummary({ booking }: { booking: BookingRecord }) {
  return <View style={styles.summary}>
    <Text style={styles.summaryTitle}>{booking.title || 'REPPD session'}</Text>
    <Text style={styles.summaryPerson}>WITH {booking.athlete_name || 'YOUR ATHLETE'}</Text>
    <Text style={styles.summaryInfo}>{dateLabel(booking.starts_at)} · {priceLabel(booking.price_pence)}</Text>
  </View>;
}

const styles = StyleSheet.create({
  loading: { minHeight: 220, justifyContent: 'center', alignItems: 'center', gap: spacing.md },
  loadingText: { color: colors.muted, fontSize: 14 },
  content: { gap: spacing.md },
  heading: { color: colors.ink, fontSize: 37, lineHeight: 39, letterSpacing: -1.5, fontWeight: '900' },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  summary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, padding: spacing.md, gap: spacing.xs },
  summaryTitle: { color: colors.ink, fontWeight: '900', fontSize: 18 },
  summaryPerson: { color: colors.muted, letterSpacing: 0.7, fontSize: 10, fontWeight: '900' },
  summaryInfo: { color: colors.ink, fontSize: 13, lineHeight: 19, marginTop: spacing.xs },
  error: { color: colors.danger, fontSize: 13 },
  footnote: { color: colors.muted, textAlign: 'center', fontSize: 11, lineHeight: 16 },
});

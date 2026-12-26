import { supabase } from '@/lib/supabase';
import { initStripe, initPaymentSheet, presentPaymentSheet, PaymentSheetError } from '@stripe/stripe-react-native';

const siteUrl = process.env.EXPO_PUBLIC_REPPD_SITE_URL || 'https://www.reppd.xyz';

export type PaymentSheetOutcome =
  | { status: 'completed' | 'cancelled' }
  | { status: 'failed'; message: string };

export type PaymentSheetOptions = {
  clientSecret: string;
  publishableKey: string;
  merchantDisplayName: string;
  returnURL: string;
};

/** Adapter implemented by the native Stripe SDK once its Expo plugin is configured. */
export type PaymentSheetAdapter = {
  present: (options: PaymentSheetOptions) => Promise<PaymentSheetOutcome>;
};

let initializedKey: string | null = null;
let stripeInitialization: Promise<void> | null = null;

const nativePaymentSheet: PaymentSheetAdapter = {
  async present(options) {
    if (!stripeInitialization || initializedKey !== options.publishableKey) {
      initializedKey = options.publishableKey;
      const pending = initStripe({ publishableKey: options.publishableKey, urlScheme: 'reppd' });
      stripeInitialization = pending;
      try {
        await pending;
      } catch (error) {
        if (stripeInitialization === pending) {
          initializedKey = null;
          stripeInitialization = null;
        }
        throw error;
      }
    } else {
      await stripeInitialization;
    }

    const initialized = await initPaymentSheet({
      merchantDisplayName: options.merchantDisplayName,
      paymentIntentClientSecret: options.clientSecret,
      returnURL: options.returnURL,
      allowsDelayedPaymentMethods: false,
    });
    if (initialized.error) {
      return { status: 'failed', message: 'The secure payment form could not be opened. Please try again.' };
    }

    const result = await presentPaymentSheet();
    if (result.didCancel || result.error?.code === PaymentSheetError.Canceled) {
      return { status: 'cancelled' };
    }
    if (result.error) {
      return { status: 'failed', message: result.error.message || 'Payment could not be completed. Please try again.' };
    }
    return { status: 'completed' };
  },
};

export class PaymentSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentSetupError';
  }
}

export async function createBookingPaymentSheet(bookingId: string, expectedUserId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) {
    throw new PaymentSetupError('This booking could not be identified.');
  }

  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session?.access_token || session.user.id !== expectedUserId) {
    throw new PaymentSetupError('Log in again to continue with payment.');
  }

  const endpoint = new URL(`/api/mobile/bookings/${encodeURIComponent(bookingId)}/payment-sheet`, siteUrl);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
  } catch {
    throw new PaymentSetupError('Payment is unavailable right now. Check your connection and try again.');
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new PaymentSetupError('Log in again to continue with payment.');
    }
    let message = 'Payment could not be prepared. Please try again.';
    try {
      const problem = await response.json() as { error?: unknown };
      if (typeof problem.error === 'string') message = problem.error;
    } catch {}
    throw new PaymentSetupError(message);
  }

  let payload: unknown;
  try { payload = await response.json(); }
  catch { throw new PaymentSetupError('Payment could not be prepared. Please try again.'); }
  if (!payload || typeof payload !== 'object' || !('paymentIntentClientSecret' in payload) || !('publishableKey' in payload) ||
    typeof payload.paymentIntentClientSecret !== 'string' || !payload.paymentIntentClientSecret.startsWith('pi_') ||
    typeof payload.publishableKey !== 'string' || !payload.publishableKey.startsWith('pk_')) {
    throw new PaymentSetupError('The payment service returned an unexpected response.');
  }

  return {
    clientSecret: payload.paymentIntentClientSecret,
    publishableKey: payload.publishableKey,
  };
}

/**
 * Payment status stays webhook-owned: this only opens the provider UI and
 * returns its result to the caller, which must refresh the booking from Supabase.
 */
export async function payForBooking(bookingId: string, expectedUserId: string, adapter: PaymentSheetAdapter = nativePaymentSheet): Promise<PaymentSheetOutcome> {
  const payment = await createBookingPaymentSheet(bookingId, expectedUserId);
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || session?.user.id !== expectedUserId) throw new PaymentSetupError('Log in again to continue with payment.');
  return adapter.present({
    ...payment,
    merchantDisplayName: 'REPPD',
    returnURL: 'reppd://stripe-redirect',
  });
}

import Head from 'expo-router/head';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { Brand } from '@/constants/Brand';
import { Fonts } from '@/constants/Fonts';

const LAST_UPDATED = '8 September 2026';

export default function PrivacyPolicyScreen() {
  return (
    <>
      <Head>
        <title>Privacy Policy — Reppd</title>
        <meta
          name="description"
          content="How Reppd collects, uses, and protects your personal data."
        />
      </Head>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Privacy Policy</Text>
        <Text style={styles.updated}>Last updated: {LAST_UPDATED}</Text>

        <Section title="Who we are">
          Reppd is operated by Alexander Lennon, a sole trader based in the United Kingdom
          (&quot;Reppd&quot;, &quot;we&quot;, &quot;us&quot;). You can contact us at{' '}
          <Text style={styles.link}>alexlennon1500@gmail.com</Text> with any questions about this
          policy or your personal data.
        </Section>

        <Section title="What we collect">
          When you create an account we collect your name, email address, and password
          (stored securely, hashed, by our authentication provider). If you sign up as an
          athlete, we also collect the profile details you provide: sport, bio, achievements,
          hourly rate, and a profile photo. When you make or receive a booking we collect the
          scheduled time, price paid, and payment status.
        </Section>

        <Section title="Payment data">
          We never see or store your full card details. Payments are processed by Stripe, our
          payment processor, and payouts to athletes are made via Stripe Connect. Stripe's own
          privacy policy governs the data you provide directly to Stripe during checkout.
        </Section>

        <Section title="How we use your data">
          We use your data to operate the marketplace: creating your account, matching buyers
          with athletes, processing payments and refunds, and — once a booking is confirmed —
          creating a Google Calendar event with a video call link and inviting both
          participants by email using a Reppd-owned Google account. We don't sell your data or
          use it for advertising.
        </Section>

        <Section title="Who we share it with">
          We share the minimum data necessary with: Stripe (payments and payouts), Supabase
          (our database, authentication, and file storage provider), and Google (creating
          calendar invites and video call links for confirmed bookings). We don't share your
          data with anyone else without your consent, except where required by law.
        </Section>

        <Section title="Data retention">
          We keep your account and booking data for as long as your account is active, and for
          a reasonable period afterwards to meet our legal, tax, and accounting obligations.
          You can ask us to delete your account and associated data at any time by contacting
          us at the email above.
        </Section>

        <Section title="Your rights">
          Under UK data protection law you have the right to access, correct, or delete your
          personal data, and to object to or restrict certain processing. To exercise any of
          these rights, contact us at <Text style={styles.link}>alexlennon1500@gmail.com</Text>.
        </Section>

        <Section title="Children's data">
          Some athletes on Reppd are under 18. Where a booking involves a minor athlete, we
          require a safeguarding measure (a parent/guardian present, or the call recorded) to
          be selected before the call is confirmed, as recorded against that booking.
        </Section>

        <Section title="Changes to this policy">
          We may update this policy from time to time. We'll update the &quot;Last updated&quot;
          date above when we do. Continued use of Reppd after a change means you accept the
          updated policy.
        </Section>
      </ScrollView>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.body}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingBottom: 48,
    maxWidth: 720,
    gap: 4,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    fontFamily: Fonts.display,
  },
  updated: {
    opacity: 0.6,
    marginBottom: 12,
  },
  section: {
    marginTop: 16,
    gap: 6,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  body: {
    lineHeight: 22,
    opacity: 0.9,
  },
  link: {
    color: Brand.primary,
  },
});

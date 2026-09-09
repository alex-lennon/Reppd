import Head from 'expo-router/head';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { Brand } from '@/constants/Brand';
import { Fonts } from '@/constants/Fonts';

const LAST_UPDATED = '8 September 2026';

export default function TermsScreen() {
  return (
    <>
      <Head>
        <title>Terms of Service — Reppd</title>
        <meta name="description" content="The terms that govern your use of Reppd." />
      </Head>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Terms of Service</Text>
        <Text style={styles.updated}>Last updated: {LAST_UPDATED}</Text>

        <Section title="About Reppd">
          Reppd is operated by Alexander Lennon, a sole trader based in the United Kingdom
          (&quot;Reppd&quot;, &quot;we&quot;, &quot;us&quot;), and is a marketplace connecting
          buyers with elite distance runners (&quot;athletes&quot;) for paid, one-hour video
          calls. By creating an account or using Reppd, you agree to these terms.
        </Section>

        <Section title="What we do (and don't do)">
          Reppd provides the platform for discovering athletes, booking a call, and handling
          payment. We are not a party to the call itself, and we don't guarantee the content,
          quality, or outcome of any call. Athletes set their own hourly rate and availability.
        </Section>

        <Section title="Payments and commission">
          Payments are processed by Stripe. When a buyer pays for a booking, Reppd retains a
          platform commission (currently 20% of the booking price) and the remainder is paid to
          the athlete via Stripe Connect. Prices are shown in GBP and include everything the
          buyer pays.
        </Section>

        <Section title="Cancellations and refunds">
          A booking that hasn't been paid for yet can be cancelled freely. Once a booking is
          confirmed (paid), either the buyer or the athlete can cancel it for a full refund up
          until the call takes place, using the &quot;Cancel &amp; refund&quot; option in the
          app. We may change this policy in the future, including introducing cut-off windows
          or partial refunds; any change will apply to bookings made after the change.
        </Section>

        <Section title="Accounts">
          You must provide accurate information when creating an account and keep your login
          details secure. You're responsible for activity that happens under your account.
        </Section>

        <Section title="Minors">
          Some athletes on Reppd are under 18. A booking with a minor athlete requires a
          safeguarding measure to be selected before payment — either a parent/guardian present
          on the call, or the call being recorded. Buyers agree to comply with the safeguarding
          measure selected for that booking.
        </Section>

        <Section title="Conduct">
          You agree not to use Reppd for any unlawful purpose, to harass or abuse another user,
          or to attempt to circumvent the platform (for example, arranging payment for a call
          outside Reppd to avoid the commission). We may suspend or terminate accounts that
          breach these terms.
        </Section>

        <Section title="Liability">
          Reppd is provided &quot;as is&quot;. To the extent permitted by law, we aren't liable
          for indirect or consequential losses arising from your use of the platform or from
          the conduct of another user during a call. Nothing in these terms limits liability
          that can't be limited under UK law, such as liability for fraud or death or personal
          injury caused by negligence.
        </Section>

        <Section title="Governing law">
          These terms are governed by the law of England and Wales, and any dispute will be
          subject to the exclusive jurisdiction of the courts of England and Wales.
        </Section>

        <Section title="Changes to these terms">
          We may update these terms from time to time. We'll update the &quot;Last
          updated&quot; date above when we do. Continued use of Reppd after a change means you
          accept the updated terms.
        </Section>

        <Section title="Contact">
          Questions about these terms can be sent to{' '}
          <Text style={styles.link}>alexlennon1500@gmail.com</Text>.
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

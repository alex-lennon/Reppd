import { StyleSheet, Text, View } from 'react-native';

import { Colors, Spacing, Typography } from '@/constants/Theme';

type HeaderProps = {
  /** Small tracked caps label above the title, e.g. "MARKETPLACE". */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center';
};

// Reusable page header for screen titles -- an optional gold eyebrow label,
// a bold title, and an optional muted subtitle underneath. Used at the top
// of a screen (Browse, Bookings, Account, ...), not as a nav/app bar.
export function Header({ eyebrow, title, subtitle, align = 'left' }: HeaderProps) {
  const centered = align === 'center';
  return (
    <View style={[styles.container, centered && styles.centered]}>
      {eyebrow ? <Text style={[styles.eyebrow, centered && styles.textCenter]}>{eyebrow}</Text> : null}
      <Text style={[styles.title, centered && styles.textCenter]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.subtitle, centered && styles.textCenter]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs,
  },
  centered: {
    alignItems: 'center',
  },
  textCenter: {
    textAlign: 'center',
  },
  eyebrow: {
    ...Typography.eyebrow,
    color: Colors.gold,
  },
  title: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.h1,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
  },
});

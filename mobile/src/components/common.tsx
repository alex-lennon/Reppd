import type { ReactNode, RefObject } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';

const brandMark = 'https://www.reppd.xyz/images/app-brand/reppd-camo-wordmark.jpg';

export function AppScreen({ children, scroll = true, scrollRef }: { children: ReactNode; scroll?: boolean; scrollRef?: RefObject<any> }) {
  const content = <View style={styles.content}>{children}</View>;
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>{scroll ? <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll}>{content}</ScrollView> : content}</SafeAreaView>;
}

export function Wordmark({ inverse = false }: { inverse?: boolean }) {
  return <Image accessibilityLabel="REPPD" source={{ uri: brandMark }} contentFit="contain" style={[styles.wordmark, inverse && styles.wordmarkInverse]} />;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

export function ActionButton({ title, onPress, secondary = false, disabled = false, busy = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; busy?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, (disabled || busy) && styles.disabled, pressed && styles.pressed]}>
    {busy ? <ActivityIndicator color={secondary ? colors.ink : colors.paper} /> : <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{title}</Text>}
  </Pressable>;
}

export function Notice({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return <View style={styles.notice}><Text style={styles.noticeTitle}>{title}</Text><Text style={styles.noticeBody}>{body}</Text>{action}</View>;
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return <View style={styles.sectionTitle}><Text style={styles.sectionHeading}>{title}</Text>{right}</View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { flexGrow: 1 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.lg },
  wordmark: { width: 142, height: 56 },
  wordmarkInverse: { opacity: 0.9 },
  wordmarkDot: { color: colors.red },
  eyebrow: { color: colors.muted, fontSize: 11, letterSpacing: 1.2, fontWeight: '800', textTransform: 'uppercase' },
  button: { backgroundColor: colors.red, minHeight: 52, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.red },
  buttonSecondary: { backgroundColor: 'transparent', borderColor: colors.ink },
  buttonText: { color: colors.paper, fontWeight: '800', fontSize: 14, letterSpacing: 0.5, textTransform: 'uppercase' },
  buttonTextSecondary: { color: colors.ink },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.78 },
  notice: { padding: spacing.lg, borderWidth: 1, borderColor: colors.line, gap: spacing.sm, backgroundColor: colors.white },
  noticeTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  noticeBody: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  sectionTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  sectionHeading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.7, color: colors.ink },
});

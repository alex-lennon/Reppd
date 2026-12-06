import type { ReactNode, Ref } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';

export function AppScreen({ children, scroll = true, scrollRef }: { children: ReactNode; scroll?: boolean; scrollRef?: Ref<ScrollView> }) {
  const content = <View style={styles.content}>{children}</View>;
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>{scroll ? <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>{content}</ScrollView> : content}</SafeAreaView>;
}

export function Wordmark() {
  return <Image accessibilityLabel="REPPD" accessible source={require('../../assets/images/reppd-wordmark.jpg')} contentFit="contain" style={styles.wordmark} />;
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
  wordmark: { width: 108, height: 45 },
  eyebrow: { color: colors.muted, fontSize: 11, letterSpacing: 1.2, fontWeight: '800', textTransform: 'uppercase' },
  button: { backgroundColor: colors.ink, minHeight: 52, borderRadius: 26, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.ink },
  buttonSecondary: { backgroundColor: 'transparent', borderColor: colors.ink },
  buttonText: { color: colors.paper, fontWeight: '800', fontSize: 14, letterSpacing: 0.5, textAlign: 'center', textTransform: 'uppercase' },
  buttonTextSecondary: { color: colors.ink },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.78 },
  notice: { padding: spacing.lg, borderRadius: 18, borderWidth: 1, borderColor: colors.line, gap: spacing.sm, backgroundColor: colors.surface },
  noticeTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  noticeBody: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  sectionTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  sectionHeading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.7, color: colors.ink },
});

import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { colors, spacing } from '@/theme';

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.wrap}>
    <Text style={styles.label}>{label}</Text>
    <TextInput placeholderTextColor={colors.muted} selectionColor={colors.accent} autoCapitalize="none" style={styles.input} {...props} accessibilityLabel={props.accessibilityLabel ?? label} />
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.ink, paddingHorizontal: spacing.md, fontSize: 16 },
});

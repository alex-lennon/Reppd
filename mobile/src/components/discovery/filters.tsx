import { StyleSheet, TextInput, View } from 'react-native';
import { colors, spacing } from '@/theme';

export function DirectoryFilters({ query, onQuery }: { query: string; onQuery: (value: string) => void }) {
  return <View style={styles.wrap}>
    <TextInput accessibilityLabel="Search athletes" placeholder="Search athletes" inputMode="search" returnKeyType="search" autoCorrect={false} placeholderTextColor={colors.muted} value={query} onChangeText={onQuery} style={styles.search} />
  </View>;
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md }, search: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 24, paddingHorizontal: spacing.md, textAlign: 'center', color: colors.ink, fontSize: 15 } });

import { StyleSheet, TextInput, View } from 'react-native';
import { colors, spacing } from '@/theme';

export function DirectoryFilters({ query, onQuery }: { query: string; onQuery: (value: string) => void }) {
  return <View style={styles.wrap}>
    <TextInput accessibilityLabel="Search athletes" placeholder="Search name, location or focus" placeholderTextColor={colors.muted} value={query} onChangeText={onQuery} style={styles.search} />
  </View>;
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md }, search: { height: 50, borderBottomWidth: 1, borderBottomColor: colors.ink, color: colors.ink, fontSize: 15 } });

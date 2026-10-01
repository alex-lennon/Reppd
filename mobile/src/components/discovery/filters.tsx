import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, spacing } from '@/theme';

export const eventGroups = ['All events', '800m & 1500m', '5K & 10K', 'Cross country', 'Half & marathon'];

export function DirectoryFilters({ query, onQuery, event, onEvent }: { query: string; onQuery: (value: string) => void; event: string; onEvent: (value: string) => void }) {
  return <View style={styles.wrap}>
    <TextInput accessibilityLabel="Search athletes" placeholder="Search name, location or focus" placeholderTextColor={colors.muted} value={query} onChangeText={onQuery} style={styles.search} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {eventGroups.map((group) => <Pressable key={group} accessibilityRole="button" accessibilityState={{ selected: event === group }} onPress={() => onEvent(group)} style={[styles.chip, event === group && styles.chipSelected]}><Text style={[styles.chipText, event === group && styles.chipTextSelected]}>{group}</Text></Pressable>)}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md }, search: { height: 50, borderBottomWidth: 1, borderBottomColor: colors.ink, color: colors.ink, fontSize: 15 }, chips: { gap: spacing.sm, paddingRight: spacing.md }, chip: { borderWidth: 1, borderColor: colors.line, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink }, chipText: { color: colors.ink, fontSize: 12, fontWeight: '700' }, chipTextSelected: { color: colors.paper } });

import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, spacing } from '@/theme';

export const eventGroups = ['All events', '800m & 1500m', '5K & 10K', 'Cross country', 'Half & marathon'];

export function DirectoryFilters({ query, onQuery, event, onEvent, sort, onSort }: { query: string; onQuery: (value: string) => void; event: string; onEvent: (value: string) => void; sort: string; onSort: (value: string) => void }) {
  return <View style={styles.wrap}>
    <TextInput accessibilityLabel="Search athletes" placeholder="Search name, location or focus" placeholderTextColor={colors.muted} value={query} onChangeText={onQuery} style={styles.search} />
    <View style={styles.sortRow}><Text style={styles.sortLabel}>SORT BY</Text>{[['featured', 'FEATURED'], ['price', 'PRICE'], ['name', 'NAME A–Z']].map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: sort === key }} onPress={() => onSort(key)}><Text style={[styles.sortOption, sort === key && styles.sortSelected]}>{label}</Text></Pressable>)}</View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {eventGroups.map((group) => <Pressable key={group} accessibilityRole="button" accessibilityState={{ selected: event === group }} onPress={() => onEvent(group)} style={[styles.chip, event === group && styles.chipSelected]}><Text style={[styles.chipText, event === group && styles.chipTextSelected]}>{group}</Text></Pressable>)}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md }, search: { height: 50, borderBottomWidth: 1, borderBottomColor: colors.ink, color: colors.ink, fontSize: 15 }, sortRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md }, sortLabel: { color: colors.muted, fontSize: 10, letterSpacing: 0.7 }, sortOption: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.4, paddingVertical: 8 }, sortSelected: { color: colors.red, textDecorationLine: 'underline' }, chips: { gap: spacing.sm, paddingRight: spacing.md }, chip: { borderWidth: 1, borderColor: colors.line, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink }, chipText: { color: colors.ink, fontSize: 12, fontWeight: '700' }, chipTextSelected: { color: colors.paper } });

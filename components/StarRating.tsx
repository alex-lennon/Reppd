import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typography } from '@/constants/Theme';

export function StarRatingDisplay({
  rating,
  count,
  size = 14,
}: {
  rating: number;
  count?: number;
  size?: number;
}) {
  const rounded = Math.round(rating);
  return (
    <View style={styles.row}>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Text key={n} style={{ fontSize: size, color: n <= rounded ? Colors.gold : Colors.border }}>
            ★
          </Text>
        ))}
      </View>
      <Text style={styles.label}>
        {rating.toFixed(1)}
        {typeof count === 'number' ? ` (${count})` : ''}
      </Text>
    </View>
  );
}

export function StarRatingInput({
  value,
  onChange,
  size = 32,
}: {
  value: number;
  onChange: (rating: number) => void;
  size?: number;
}) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={4}>
          <Text style={{ fontSize: size, color: n <= value ? Colors.gold : Colors.border }}>★</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
  },
  label: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.textSecondary,
  },
});

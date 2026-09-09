import { Pressable, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { Brand } from '@/constants/Brand';
import { Fonts } from '@/constants/Fonts';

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
          <Text key={n} style={{ fontSize: size, color: n <= rounded ? Brand.accent : Brand.border }}>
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
          <Text style={{ fontSize: size, color: n <= value ? Brand.accent : Brand.border }}>★</Text>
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
    fontFamily: Fonts.mono,
    fontSize: 13,
    opacity: 0.7,
  },
});

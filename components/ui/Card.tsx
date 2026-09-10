import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/Theme';

type CardProps = Omit<ViewProps, 'style'> & {
  /** Subtle gold border, for content that should read as a distinct block. */
  outlined?: boolean;
  /** When given, the card renders as a Pressable (e.g. a tappable list row). */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

// A raised surface against the dark maroon background -- used for anything
// that needs to visually separate from the page (list rows, profile blocks,
// summary panels).
export function Card({ outlined = true, onPress, style, ...viewProps }: CardProps) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.base, outlined && styles.outlined, pressed && styles.pressed, style]}
        {...viewProps}
      />
    );
  }
  return <View style={[styles.base, outlined && styles.outlined, style]} {...viewProps} />;
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
  },
  outlined: {
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pressed: {
    opacity: 0.85,
  },
});

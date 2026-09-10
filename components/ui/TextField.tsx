import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { Colors, Radius, Spacing, Typography } from '@/constants/Theme';

// Gold-outlined text input matching the Button/Card treatment -- transparent
// background, cream text, muted cream placeholder.
export function TextField(props: TextInputProps) {
  const { style, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor={Colors.textSecondary}
      style={[styles.input, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 13,
    fontSize: Typography.size.bodyLarge,
    fontFamily: Typography.body,
    color: Colors.textPrimary,
  },
});

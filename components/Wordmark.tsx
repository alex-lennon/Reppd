import { Image, StyleSheet } from 'react-native';

// The actual logo lockup (gold wordmark on its own maroon backing), sized by
// height with the source's native ~2:1 aspect ratio -- it carries its own
// background so it reads as a small badge wherever it's placed.
export function Wordmark({ height = 52 }: { height?: number }) {
  return (
    <Image
      source={require('@/assets/images/logo-wordmark.png')}
      style={[styles.image, { height, width: height * 2, marginBottom: height * 0.15 }]}
      resizeMode="cover"
    />
  );
}

const styles = StyleSheet.create({
  image: {
    borderRadius: 10,
    alignSelf: 'center',
  },
});

import { Image, StyleSheet } from 'react-native';

// The gold wordmark on a transparent background, sized by height at the
// source's native ~2:1 aspect ratio -- sits directly on the page background
// rather than carrying its own backing box.
export function Wordmark({ height = 52 }: { height?: number }) {
  return (
    <Image
      source={require('@/assets/images/logo-wordmark-transparent.png')}
      style={[styles.image, { height, width: height * 2 }]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({
  image: {
    alignSelf: 'center',
  },
});

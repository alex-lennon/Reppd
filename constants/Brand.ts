// Reppd's brand palette, taken from the logo: a bold italic wordmark in gold
// on deep maroon. Used for buttons, links, selected states, and accents
// across the app (background/text still come from Colors.ts's light/dark
// theme via components/Themed).
export const Brand = {
  primary: '#7A1B2E',
  primaryPressed: '#5C1220',
  primaryMuted: 'rgba(122, 27, 46, 0.08)',
  primaryMutedBorder: 'rgba(122, 27, 46, 0.35)',
  accent: '#D4A72C',
  danger: '#B3261E',
  success: '#16a34a',
  border: '#E7DED8',
  surfaceMuted: '#F7F1EC',
};

// Spread onto a card's style array for a subtle lift instead of a flat
// border-only box. shadow* covers iOS/web, elevation covers Android.
export const CardShadow = {
  shadowColor: '#2B1014',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
};

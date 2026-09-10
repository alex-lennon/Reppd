// The new Reppd design system: dark maroon/gold, "premium, confident, sporty".
// Single source of truth for the redesign -- rolled out screen by screen.
// Once every screen has moved over, this should replace Brand.ts/Colors.ts
// (which still power the old light/dark theme on screens not yet migrated).
import { Fonts } from './Fonts';

export const Colors = {
  // Base surfaces -- a fixed dark theme, not adaptive to system light/dark
  // (the brand is always this deep wine tone, day or night).
  background: '#2B0A0A',
  surface: '#3A1010',
  surfaceRaised: '#471414',

  // Gold accent -- text, borders, primary buttons.
  gold: '#D4A02C',
  goldMuted: 'rgba(212, 160, 44, 0.55)',
  border: 'rgba(212, 160, 44, 0.4)',

  // Body copy on the dark background.
  textPrimary: '#F7F1E6',
  textSecondary: 'rgba(247, 241, 230, 0.65)',
  textOnGold: '#2B0A0A',

  danger: '#F0776C',
  success: '#5FB584',
} as const;

export const Typography = {
  display: Fonts.display, // Anton -- wordmark / hero numerals only
  body: Fonts.body, // Public Sans
  bodyBold: Fonts.bodyBold,

  size: {
    eyebrow: 12,
    small: 13,
    body: 15,
    bodyLarge: 16,
    subtitle: 17,
    h3: 20,
    h2: 26,
    h1: 34,
  },

  // Tracked small-caps treatment for taglines/eyebrows, e.g. "ATHLETES. FOR ATHLETES."
  eyebrow: {
    fontFamily: Fonts.bodyBold,
    fontSize: 12,
    letterSpacing: 2.5,
    textTransform: 'uppercase' as const,
  },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

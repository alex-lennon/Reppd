import { Colors as Theme } from './Theme';

// Compatibility shim over constants/Theme.ts (the actual design system) for
// any call site not yet migrated to import Theme directly. New code should
// use Theme/Typography/Spacing/Radius from './Theme' instead.
export const Brand = {
  primary: Theme.gold,
  primaryPressed: '#B98A22',
  primaryMuted: 'rgba(212, 160, 44, 0.12)',
  primaryMutedBorder: Theme.border,
  accent: Theme.gold,
  danger: Theme.danger,
  success: Theme.success,
  border: Theme.border,
  surfaceMuted: Theme.surface,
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

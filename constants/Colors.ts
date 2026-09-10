import { Colors as Theme } from './Theme';

// Reppd is a single fixed dark-maroon/gold brand, not an adaptive
// light/dark app -- both keys resolve to the same palette so existing
// code that reads Colors[colorScheme] (via components/Themed) still works
// without threading a redesign decision through every call site.
const themed = {
  text: Theme.textPrimary,
  background: Theme.background,
  tint: Theme.gold,
  tabIconDefault: Theme.goldMuted,
  tabIconSelected: Theme.gold,
};

export default {
  light: themed,
  dark: themed,
};

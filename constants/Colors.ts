import { Brand } from './Brand';

const tintColorLight = Brand.primary;
const tintColorDark = Brand.accent;

export default {
  light: {
    text: '#231A1D',
    background: '#FFFCFA',
    tint: tintColorLight,
    tabIconDefault: '#C9B8BC',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#F7F1EC',
    background: '#171013',
    tint: tintColorDark,
    tabIconDefault: '#6B5A5E',
    tabIconSelected: tintColorDark,
  },
};

import { useColorScheme } from 'react-native';
import { colors } from './tokens';

/** The L1 identity (see design/tokens.mjs): lavender ground, plum cards, lime actions. */
export type Theme = { [K in keyof typeof colors.light]: string };
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? colors.dark : colors.light);

/** Loaded in App.tsx. One family, Bricolage Grotesque: 800 for display, 500 for buttons and labels, 400 for text. */
export const fonts = {
  display: 'BricolageGrotesque_800ExtraBold',
  medium: 'BricolageGrotesque_500Medium',
  text: 'BricolageGrotesque_400Regular',
};

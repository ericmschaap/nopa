import { createContext, useContext } from 'react';
import { fields } from './tokens';

/** The roles on the field a component sits on (design/tokens.mjs). Set with <OnField>. */
export type FieldName = keyof typeof fields;
export type Theme = { [K in keyof typeof fields.sun]: string };
const Ground = createContext<FieldName>('sun');
export const OnField = Ground.Provider;
export const useTheme = (): Theme => fields[useContext(Ground)];

/** Loaded in App.tsx. Anton for goals, headings and main buttons, in capitals; Inter for the rest. */
export const fonts = {
  display: 'Anton_400Regular',
  strong: 'Inter_700Bold',
  text: 'Inter_500Medium',
};

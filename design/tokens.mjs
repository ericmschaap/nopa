// Nopa's visual identity "L1", agreed with Eric on 30 Nov 2026: lavender ground, plum cards,
// lime for every action, Bricolage Grotesque. This file is the single source for colour and
// type in code. The names match the Figma variables (Foundations page of "Nopa — app").
// After changing anything here run `npm run tokens`, which rewrites
// athlete/src/ui/tokens.ts and supporter/tokens.css. `npm run lint` fails if they are stale.

export const colors = {
  light: {
    ground: '#C9B6FF', //   page background: lavender
    ink: '#24123F', //      text and outlines: plum
    muted: '#4E3D6E', //    secondary text (5:1 on ground)
    line: '#B7A1F7', //     hairlines and quiet dots
    soft: '#D9CBFF', //     a raised panel on the ground
    card: '#24123F', //     note cards: plum
    onCard: '#F3EEFF', //   text on a card
    action: '#D6F04A', //   buttons and anything you tap to act: lime
    onAction: '#24123F', // text on an action
    alert: '#8A0F33', //    errors and "remove"
  },
  dark: {
    ground: '#1B0F30',
    ink: '#EDE6FF',
    muted: '#B7A8D9',
    line: '#3A2A5C',
    soft: '#2C1B4A',
    card: '#2E1C4F',
    onCard: '#F3EEFF',
    action: '#D6F04A',
    onAction: '#24123F',
    alert: '#FF8FA3',
  },
};

/** One family, three weights: 800 for display and names, 500 for buttons and labels, 400 for text. */
export const font = {
  family: 'Bricolage Grotesque',
  weights: { text: 400, medium: 500, display: 800 },
  googleCss: 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,800&display=swap',
};

export const radius = { card: 28, pill: 40, field: 18 };

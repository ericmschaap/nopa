// Korda's visual identity, picked by Eric on 27 Dec 2026 (#51): flat fields of sun yellow and
// cobalt, one whole place per sport, Anton for the big words and Inter for everything else.
// It replaces the lavender look (L1). This file is the single source for colour and type in code.
// The names match the Figma variables (Foundations page). After changing anything here run
// `npm run tokens`, which rewrites athlete/src/ui/tokens.ts, supporter/tokens.css and the drawn
// places. `npm run lint` fails if they are stale.

export const palette = {
  sun: '#F6B62C',
  cobalt: '#2D5BD8',
  cream: '#FBF4E2',
  ink: '#16161D',
  white: '#FFFFFF',
  tomato: '#E5482F',
  pink: '#F7A8B8',
  aqua: '#8FD0F2',
  pine: '#2E9E62',
};

/**
 * A screen is one or two flat fields. Each field has its own set of roles, so a button or a line
 * of text looks right on whichever field it sits. There is no separate dark mode: the fields
 * are the look.
 */
export const fields = {
  sun: {
    ground: '#F6B62C',
    ink: '#16161D',
    muted: '#4A3808', //    secondary text (at least 4.5:1 on its ground, like every pair here)
    line: '#D99A12', //     hairlines
    soft: '#FFD36B', //     text fields and quiet panels
    action: '#2D5BD8', //   the one thing to tap
    onAction: '#FFFFFF',
    alert: '#8C1C0A', //    errors and "remove"
  },
  cobalt: {
    ground: '#2D5BD8',
    ink: '#FFFFFF',
    muted: '#E3EAFC',
    line: '#6C8DE6',
    soft: '#2148B4',
    action: '#FFFFFF',
    onAction: '#2148B4',
    alert: '#FFDCD5',
  },
  cream: {
    ground: '#FBF4E2',
    ink: '#16161D',
    muted: '#5E5848',
    line: '#E3D8BC',
    soft: '#FFFFFF',
    action: '#2D5BD8',
    onAction: '#FFFFFF',
    alert: '#B02A14',
  },
};

/** Which fields a place sits on: the picture on top, the message and the button below. */
export const places = {
  run: { top: 'sun', bottom: 'cobalt' },
  swim: { top: 'cobalt', bottom: 'sun' },
  lift: { top: 'sun', bottom: 'cobalt' },
  climb: { top: 'sun', bottom: 'cobalt' },
  other: { top: 'sun', bottom: 'cobalt' },
};

/** Anton for goals, headings and main buttons, always in capitals. Inter for all else. */
export const font = {
  display: 'Anton',
  text: 'Inter',
  weights: { text: 500, strong: 700 },
  googleCss: 'https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@500;700&display=swap',
};

export const radius = { card: 24, pill: 40, field: 16 };

/**
 * People in a circle: initials on a colour that comes from their name, so it stays the same on
 * every screen. Each pair is [fill, letters]. All light, with an ink ring, so they read on any field.
 */
export const avatar = [
  ['#FFFFFF', '#16161D'],
  ['#F7A8B8', '#16161D'], // pink
  ['#8FD0F2', '#16161D'], // aqua
  ['#FFE08A', '#16161D'], // pale sun
  ['#B7E3C8', '#16161D'], // mint
  ['#FFC2A3', '#16161D'], // peach
];

// Writes the look from design/tokens.mjs and design/scenes.mjs into the places that use it.
// `node scripts/tokens.mjs` writes; `node scripts/tokens.mjs --check` exits 1 if a file is stale.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { avatar, fields, font, palette, places, radius } from '../design/tokens.mjs';
import { scenes } from '../design/scenes.mjs';

const head = 'Generated from design/ by `npm run tokens`. Do not edit by hand.';
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const vars = (set) => Object.entries(set).map(([k, v]) => `--${kebab(k)}: ${v};`).join(' ');

const css = `/* ${head} */
:root {
  ${vars(palette)}
  --display: "${font.display}", Impact, "Arial Narrow", sans-serif;
  --text: "${font.text}", system-ui, -apple-system, "Segoe UI", sans-serif;
  --radius-card: ${radius.card}px; --radius-pill: ${radius.pill}px; --radius-field: ${radius.field}px;
  color-scheme: light;
}
/* A field sets the roles for everything on it. */
${Object.entries(fields).map(([name, set]) => `.on-${name} { ${vars(set)} background: var(--ground); color: var(--ink); }`).join('\n')}
`;

const ts = `// ${head}
export const palette = ${JSON.stringify(palette, null, 2)} as const;
export const fields = ${JSON.stringify(fields, null, 2)} as const;
export const places = ${JSON.stringify(places, null, 2)} as const;
export const radius = ${JSON.stringify(radius)} as const;
export const avatar = ${JSON.stringify(avatar)} as const;
`;

const sceneTs = `// ${head}
export type Scene = { label: string; art: string; spots: number[][] };
export const scenes: Record<'run' | 'swim' | 'lift' | 'climb' | 'other', Scene> = ${JSON.stringify(scenes, null, 2)};
`;
const sceneJs = `// ${head}
window.KORDA_PLACES = ${JSON.stringify(places)};
window.KORDA_SCENES = ${JSON.stringify(scenes, null, 2)};
`;

const out = {
  'supporter/tokens.css': css, 'supporter/scenes.js': sceneJs,
  'athlete/src/ui/tokens.ts': ts, 'athlete/src/ui/scenes.ts': sceneTs,
};
const check = process.argv.includes('--check');
let stale = 0;
for (const [path, text] of Object.entries(out)) {
  if (check) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) { stale++; console.error(`${path} is out of date: run npm run tokens`); }
  } else writeFileSync(path, text);
}
process.exit(stale ? 1 : 0);

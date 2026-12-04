// Writes the identity tokens from design/tokens.mjs into the places that use them.
// `node scripts/tokens.mjs` writes; `node scripts/tokens.mjs --check` exits 1 if a file is stale.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { avatar, colors, font, radius } from '../design/tokens.mjs';

const head = 'Generated from design/tokens.mjs by `npm run tokens`. Do not edit by hand.';
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const vars = (set) => Object.entries(set).map(([k, v]) => `--${kebab(k)}: ${v};`).join(' ');

const css = `/* ${head} */
:root {
  ${vars(colors.light)}
  --font: "${font.family}", system-ui, -apple-system, "Segoe UI", sans-serif;
  --radius-card: ${radius.card}px; --radius-pill: ${radius.pill}px; --radius-field: ${radius.field}px;
  ${avatar.map(([bg, fg], i) => `--avatar-${i + 1}: ${bg}; --on-avatar-${i + 1}: ${fg};`).join(' ')}
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { ${vars(colors.dark)} color-scheme: dark; }
}
:root[data-theme="dark"] { ${vars(colors.dark)} color-scheme: dark; }
`;

const ts = `// ${head}
export const colors = ${JSON.stringify(colors, null, 2)} as const;
export const radius = ${JSON.stringify(radius)} as const;
export const avatar = ${JSON.stringify(avatar)} as const;
`;

const out = { 'supporter/tokens.css': css, 'athlete/src/ui/tokens.ts': ts };
const check = process.argv.includes('--check');
let stale = 0;
for (const [path, text] of Object.entries(out)) {
  if (check) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) { stale++; console.error(`${path} is out of date: run npm run tokens`); }
  } else writeFileSync(path, text);
}
process.exit(stale ? 1 : 0);

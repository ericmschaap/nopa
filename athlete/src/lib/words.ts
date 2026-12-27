// Session words (#43): each sport names its light, hard and big sessions in its own words.
// The athlete can rename them. The database holds the same defaults (default_session_words);
// e2e/db.test.mjs checks the two agree.
import type { Kind } from './plan.ts';

export type Sport = 'run' | 'swim' | 'lift' | 'climb' | 'other';
export type Words = Record<Kind, string>;

export const SPORTS: { id: Sport; label: string }[] = [
  { id: 'run', label: 'Running' },
  { id: 'swim', label: 'Swimming' },
  { id: 'lift', label: 'Lifting' },
  { id: 'climb', label: 'Climbing or hiking' },
  { id: 'other', label: 'Something else' },
];

export const DEFAULT_WORDS: Record<Sport, Words> = {
  run: { light: 'easy run', hard: 'intervals', big: 'long run' },
  swim: { light: 'easy swim', hard: 'sets', big: 'long swim' },
  lift: { light: 'technique', hard: 'heavy day', big: 'max day' },
  climb: { light: 'short outing', hard: 'training', big: 'big day' },
  other: { light: 'easy', hard: 'hard', big: 'big' },
};

/** The words a circle uses: its sport's defaults, with the athlete's own names on top. */
export function wordsFor(sport: Sport | string | null | undefined, own?: Partial<Words> | null): Words {
  const base = DEFAULT_WORDS[(sport as Sport) in DEFAULT_WORDS ? (sport as Sport) : 'other'];
  const out = { ...base };
  for (const k of ['light', 'hard', 'big'] as Kind[]) {
    const w = own?.[k]?.trim();
    if (w) out[k] = w;
  }
  return out;
}

/** "easy" alone reads oddly ("today's easy"), so bare adjectives get "one". */
export function sessionName(words: Words, kind: Kind): string {
  const w = words[kind];
  return /^(easy|hard|big|light|long)$/i.test(w) ? `${w} one` : w;
}

/** "an easy run", "a heavy day", "a big one"; but plain "intervals", "technique". */
export function withArticle(name: string): string {
  if (/[^s]s$|^(technique|training)$/i.test(name)) return name;
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

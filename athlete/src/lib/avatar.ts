/** Avatars for the people in a circle: initials on a colour that comes from the name. */

/** One or two letters: "Sam" -> "S", "Anna Lee" -> "AL", "  " -> "·". Works with accents and emoji. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '·';
  const first = (w: string) => Array.from(w)[0] ?? '';
  const letters = words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : first(words[0]);
  return letters.toLocaleUpperCase();
}

/** A stable colour slot for a name, 0..count-1. Ignores case and spaces, so "mum" and "Mum " match. */
export function colourIndex(name: string, count: number): number {
  const key = name.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  let h = 0;
  for (const ch of key) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return count > 0 ? h % count : 0;
}

/**
 * The people shown in "Your circle": the athlete first, then everyone whose message the athlete
 * has opened, once each, in the order they first wrote. Messages not yet opened stay a surprise.
 */
export function circlePeople(athlete: string, notes: { sender_name: string; heard_at: string | null }[]): string[] {
  const seen = new Set([athlete.trim().toLocaleLowerCase()]);
  const people = [athlete.trim()];
  for (const n of notes) {
    if (!n.heard_at) continue;
    const name = n.sender_name.trim();
    const key = name.toLocaleLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    people.push(name);
  }
  return people;
}

/** The line under the faces: "Just you so far", "You and Mum", "You, Mum and 3 others". */
export function circleLine(people: string[]): string {
  const others = people.slice(1);
  if (others.length === 0) return 'Just you so far. Your people show up here once you open their messages.';
  if (others.length === 1) return `You and ${others[0]}`;
  if (others.length <= 3) return `You, ${others.slice(0, -1).join(', ')} and ${others[others.length - 1]}`;
  return `You, ${others.slice(0, 2).join(', ')} and ${others.length - 2} others`;
}

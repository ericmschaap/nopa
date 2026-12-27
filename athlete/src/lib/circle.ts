// Pure helpers for circles. No React Native imports, so they run under `node --test`.

export type Circle = {
  id: string;
  name: string;
  /** The athlete's first name, shown to supporters. */
  athlete_name: string;
  finish_date: string; // YYYY-MM-DD
  share_token: string;
  /** Private: opens this goal on another phone or browser. */
  owner_token: string;
  /** #43: the sport sets the session words; the athlete's own names override them. */
  sport: string;
  session_words: Partial<Record<'light' | 'hard' | 'big', string>> | null;
  show_titles: boolean;
  created_at: string;
};

export type CircleInput = { who: string; name: string; day: string; month: string; year: string };

export type CircleValidation =
  | { ok: true; who: string; name: string; finishDate: string }
  | { ok: false; error: string };

const pad = (n: number) => String(n).padStart(2, '0');

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Check the create form. `today` is the athlete's local date. */
export function validateCircle(input: CircleInput, today: Date = new Date()): CircleValidation {
  const who = input.who.trim();
  if (!who) return { ok: false, error: 'Add your first name, so your people know whose link it is.' };
  if (who.length > 30) return { ok: false, error: 'Just your first name is enough.' };
  const name = input.name.trim();
  if (!name) return { ok: false, error: 'Give your goal a name.' };
  if (name.length > 80) return { ok: false, error: 'That name is a little long. Keep it under 80 characters.' };

  if (!input.day.trim() || !input.month.trim() || !input.year.trim()) {
    return { ok: false, error: 'Add the day: day, month and year.' };
  }
  const [day, month, year] = [input.day, input.month, input.year].map((v) => Number(v.trim()));
  const date = new Date(year, month - 1, day);
  const real =
    Number.isInteger(day) && Number.isInteger(month) && Number.isInteger(year) &&
    year >= 1000 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  if (!real) return { ok: false, error: "That date doesn't exist. Check the day, month and year." };

  const finishDate = `${year}-${pad(month)}-${pad(day)}`;
  if (finishDate < toIsoDate(today)) return { ok: false, error: 'That day has already passed. Pick today or later.' };
  return { ok: true, who, name, finishDate };
}

/** The link an athlete sends to their people. */
export function shareLink(supporterUrl: string, shareToken: string): string {
  return `${supporterUrl.replace(/\/+$/, '')}/?c=${encodeURIComponent(shareToken)}`;
}

/** "Your own link": the athlete app with the owner token. Keep it private. */
export function ownLink(appUrl: string, ownerToken: string): string {
  return `${appUrl.replace(/\/+$/, '')}/?own=${encodeURIComponent(ownerToken)}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2027-09-26" -> "26 September 2027" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** ISO timestamp -> "23 November, 14:05" in the phone's time zone. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Whole days from today until the finish date (0 on the day, negative after). */
export function daysUntil(iso: string, today: Date = new Date()): number {
  const [y, m, d] = iso.split('-').map(Number);
  const a = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - a) / 86_400_000);
}

/** "2027-09-26" -> "26 Sept", for a corner of a screen. */
export function shortDate(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'March', 'April', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'][m - 1]}`;
}

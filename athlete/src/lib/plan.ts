// The plan and its calendar: pure helpers, no React Native imports.

import { sessionName, type Words } from './words.ts';

/** Every session is light, hard or big underneath; words.ts names them in the sport's words. */
export type Kind = 'light' | 'hard' | 'big';
export type PlanSession = {
  id: string; day: string; kind: Kind; minutes: number;
  /** From an imported calendar: local start time ("18:00:00") and the session's own title. */
  starts_at?: string | null; title?: string | null;
  /** When the athlete said how it went (#42); lights the step on the trail. */
  done_at?: string | null;
  /** The athlete tapped "Not today" (#42). Tells no one. */
  not_today_at?: string | null;
};
export type PlanNote = {
  id: string; session_id: string | null; sender_name: string; created_at: string; heard_at: string | null;
  /** "Any training day" messages: the day it was given out (#40); null while it waits its turn. */
  due_on?: string | null;
  /** A loved message brought back on a quiet training day (#40). */
  resurfaced_on?: string | null;
};
/** Monday first. null is a rest day. */
export type UsualWeek = ({ kind: Kind; minutes: number } | null)[];

export const KINDS: Kind[] = ['light', 'hard', 'big'];
export const USUAL_MINUTES: Record<Kind, number> = { light: 30, hard: 45, big: 75 };
export const LENGTHS = [20, 30, 45, 60, 75, 90, 120, 180];
export const DEFAULT_WEEK: UsualWeek = [null, { kind: 'hard', minutes: 45 }, null, { kind: 'light', minutes: 30 }, null, null, { kind: 'big', minutes: 75 }];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number) => String(n).padStart(2, '0');
const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

/** Local calendar day as YYYY-MM-DD. */
export function isoDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function addDays(iso: string, n: number): string {
  const d = parse(iso); d.setDate(d.getDate() + n); return isoDay(d);
}
export function daysBetween(from: string, to: string): number {
  const a = parse(from), b = parse(to);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);
}
/** Monday = 0 … Sunday = 6. */
export function weekdayIndex(iso: string): number { return (parse(iso).getDay() + 6) % 7; }
export function dayOfMonth(iso: string): number { return parse(iso).getDate(); }

/** The days a calendar shows: whole weeks, starting on the Monday of today's week (or `page` blocks later). */
export function calendarDays(today: string, weeks = 5, page = 0): string[] {
  const start = addDays(today, -weekdayIndex(today) + page * weeks * 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}
/** "November" or "November – December" for the days shown. */
export function monthsShown(days: string[]): string {
  const a = parse(days[0]).getMonth(), b = parse(days[days.length - 1]).getMonth();
  return a === b ? MONTHS[a] : `${MONTHS[a]} – ${MONTHS[b]}`;
}
/** "Today", "Tomorrow", "Saturday", and from a week out "Saturday 5 December". */
export function dayLabel(iso: string, today: string): string {
  const n = daysBetween(today, iso), d = parse(iso);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  return n >= 2 && n < 7 ? DAYS[d.getDay()] : `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
/** "Saturday's hard one", "today's easy one". */
export function sessionPhrase(s: PlanSession, today: string, words: Words): string {
  const label = dayLabel(s.day, today);
  return `${label === 'Today' || label === 'Tomorrow' ? label.toLowerCase() : label}'s ${sessionName(words, s.kind)}`;
}
export function howLong(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return `${h === 1 ? '1 hour' : `${h} hours`}${m ? ` ${m}` : ''}`;
}
export function shortLong(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return `${h} h${m ? ` ${m}` : ''}`;
}
export function nameList(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * The messages a session plays, oldest first: the unheard ones left for that day, the
 * "any time" ones, and any still unheard from an earlier day (skipped or cut short).
 */
export function notesForSession<N extends PlanNote>(session: PlanSession, sessions: PlanSession[], notes: N[]): N[] {
  const dayOf = new Map(sessions.map((s) => [s.id, s.day]));
  return notes
    .filter((n) => {
      if (n.heard_at) return false;
      if (n.session_id === null || n.session_id === session.id) return true;
      const day = dayOf.get(n.session_id);
      return day === undefined || day < session.day;
    })
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export type DayDots = { waiting: number; heard: number };

/** The day a note's session is on, or null for "any time" (or a session that was taken off). */
function sessionDay(n: PlanNote, sessions: PlanSession[]): string | null {
  if (!n.session_id) return null;
  return sessions.find((s) => s.id === n.session_id)?.day ?? null;
}

/**
 * The messages the athlete can open now, oldest first: unopened ones left for today or an
 * earlier day, and the "any training day" ones given out by today (one or two a training day,
 * see prepare_day in the database). Messages for a later day stay closed until that day.
 */
export function openNow<N extends PlanNote>(sessions: PlanSession[], notes: N[], today: string): N[] {
  return notes
    .filter((n) => {
      if (n.heard_at) return false;
      if (!n.session_id) return !!n.due_on && n.due_on <= today;
      const day = sessionDay(n, sessions);
      return day === null || day <= today;
    })
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** A message the athlete loved, back on a quiet training day (already opened, so shown apart). */
export function cameBack<N extends PlanNote>(notes: N[], today: string): N[] {
  return notes.filter((n) => n.resurfaced_on === today && !(n.heard_at && isoDay(new Date(n.heard_at)) === today));
}

/** Messages opened on a given (local) day, oldest first: they stay there to read or play again. */
export function openedOn<N extends PlanNote>(notes: N[], day: string): N[] {
  return notes.filter((n) => n.heard_at && isoDay(new Date(n.heard_at)) === day).sort((a, b) => a.heard_at!.localeCompare(b.heard_at!));
}

/** How many unopened messages wait for a later day. */
export function closedFor(sessions: PlanSession[], notes: PlanNote[], day: string): number {
  return notes.filter((n) => !n.heard_at && sessionDay(n, sessions) === day).length;
}

/**
 * What the athlete's calendar shows under each day: messages waiting (today holds everything
 * that can be opened now; a later day holds the ones left for it), and messages opened that day.
 */
export function dotsByDay(sessions: PlanSession[], notes: PlanNote[], today: string): Record<string, DayDots> {
  const out: Record<string, DayDots> = {};
  const at = (day: string) => (out[day] ??= { waiting: 0, heard: 0 });
  for (const n of notes) {
    if (n.heard_at) { at(isoDay(new Date(n.heard_at))).heard++; continue; }
    if (!n.session_id && !n.due_on) continue;   // waiting its turn for a training day
    const day = sessionDay(n, sessions);
    at(day !== null && day > today ? day : today).waiting++;
  }
  return out;
}

export function waitingLine(n: number): string {
  return n === 0 ? 'No one has left a message here yet.' : n === 1 ? 'One message is waiting for you.' : `${n} messages are waiting for you.`;
}

/** Each person once, as they first wrote their name. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, string>();
  for (const n of names) { const name = n.trim(), key = name.toLocaleLowerCase(); if (name && !seen.has(key)) seen.set(key, name); }
  return [...seen.values()];
}
/** "Anna is with you today." The names show before the words are opened (019). */
export function withYouLine(names: string[]): string {
  const who = uniqueNames(names);
  if (who.length === 0) return '';
  const list = who.length <= 3 ? nameList(who) : `${who.slice(0, 2).join(', ')} and ${who.length - 2} others`;
  return `${list} ${who.length === 1 ? 'is' : 'are'} with you today.`;
}
/** The next session after today, if there is one. */
export function nextSession<S extends PlanSession>(sessions: S[], today: string): S | null {
  return sessions.filter((s) => s.day > today).sort((a, b) => a.day.localeCompare(b.day))[0] ?? null;
}
